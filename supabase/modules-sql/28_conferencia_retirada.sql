-- Conferência na empresa: o que o motorista recebeu entra na rota; o que faltou sai dela
-- e vira um problema para a gestão resolver (enviar de novo, outro motorista ou cancelar).

-- Depois que uma parada sai: ordem sem buracos, mapa atualizado e nada de rota vazia aberta.
CREATE OR REPLACE FUNCTION ec_private.reorganizar_rota(p_rota uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.rotas_planejadas%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.rotas_planejadas WHERE id=p_rota FOR UPDATE;
  IF NOT FOUND OR r.status NOT IN ('planejada','em_execucao') THEN RETURN; END IF;
  UPDATE public.entregas e SET ordem_na_rota=x.pos
    FROM (SELECT id,row_number() OVER(ORDER BY ordem_na_rota NULLS LAST,id)::integer pos FROM public.entregas WHERE rota_id=p_rota) x
    WHERE e.id=x.id AND e.ordem_na_rota IS DISTINCT FROM x.pos;
  UPDATE public.rotas_planejadas SET metricas_fonte=NULL,metricas_atualizadas_em=NULL,ordem_paradas_json=(
    SELECT COALESCE(jsonb_agg(to_jsonb(e)||jsonb_build_object('sequencia',e.ordem_na_rota,'destinatario',e.destinatario_nome,
      'nome_local',c.nome_identificador,'endereco_formatado',c.endereco_completo,
      'coordenadas',jsonb_build_object('lat',c.latitude,'lng',c.longitude)) ORDER BY e.ordem_na_rota,e.id),'[]'::jsonb)
    FROM public.entregas e JOIN public.clientes_enderecos c ON c.id=e.cliente_endereco_id AND c.empresa_id=e.empresa_id WHERE e.rota_id=p_rota
  ) WHERE id=p_rota;
  IF EXISTS(SELECT 1 FROM public.entregas WHERE rota_id=p_rota) AND (r.status='em_execucao'
    OR EXISTS(SELECT 1 FROM public.entregas WHERE rota_id=p_rota AND status NOT IN ('entregue','tentativa_falha','cancelada'))) THEN RETURN; END IF;
  UPDATE public.rotas_planejadas SET status='concluida',concluida_em=CASE WHEN r.status='em_execucao' THEN now() END WHERE id=p_rota;
  -- O envio já marca o motorista como "em rota". Sem mais nenhuma rota, ele fica livre, mesmo que nunca tenha iniciado.
  IF NOT EXISTS(SELECT 1 FROM public.rotas_planejadas WHERE motorista_id=r.motorista_id
      AND (status='em_execucao' OR (r.status='planejada' AND status='planejada'))) THEN
    UPDATE public.motoristas SET status='disponivel',updated_at=now()
      WHERE id=r.motorista_id AND (r.status='em_execucao' OR status='em_rota');
  END IF;
END $$;
REVOKE ALL ON FUNCTION ec_private.reorganizar_rota(uuid) FROM PUBLIC,anon,authenticated;

-- Corrige quem ficou "em rota" sem nenhuma rota aberta.
UPDATE public.motoristas m SET status='disponivel',updated_at=now()
  WHERE m.status='em_rota' AND NOT EXISTS(SELECT 1 FROM public.rotas_planejadas r
    WHERE r.motorista_id=m.id AND r.status IN ('planejada','em_execucao'));

-- p_faltaram: [{"id":"...","motivo":"nao_pronto|nao_encontrado|danificado"}]
CREATE OR REPLACE FUNCTION public.conferir_retirada_pedidos(p_recebidos uuid[],p_faltaram jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE recebidos uuid[]:=COALESCE(p_recebidos,'{}'::uuid[]); item record; f public.pedidos_fluxo%ROWTYPE; e public.entregas%ROWTYPE;
  dono public.pedidos_fluxo%ROWTYPE; primeira uuid; razao text; rotas uuid[]:='{}'; rota uuid;
BEGIN
  IF auth.uid() IS NULL OR jsonb_typeof(p_faltaram) IS DISTINCT FROM 'array'
    OR cardinality(recebidos)+jsonb_array_length(p_faltaram) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Pedidos inválidos'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_faltaram) x WHERE (x->>'id')::uuid=ANY(recebidos))
    OR (SELECT count(*)<>count(DISTINCT x->>'id') FROM jsonb_array_elements(p_faltaram) x) THEN RAISE EXCEPTION 'Pedidos inválidos'; END IF;
  primeira:=COALESCE(recebidos[1],(p_faltaram->0->>'id')::uuid);
  SELECT * INTO dono FROM public.pedidos_fluxo WHERE entrega_id=primeira;
  IF NOT FOUND OR public.fn_usuario_pode_operar_motorista(dono.empresa_id,dono.motorista_id) IS NOT TRUE
    OR NOT EXISTS(SELECT 1 FROM public.motoristas WHERE id=dono.motorista_id AND empresa_id=dono.empresa_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(dono.empresa_id::text||':'||dono.motorista_id::text,0));
  FOR item IN SELECT (x->>'id')::uuid id,x->>'motivo' motivo FROM jsonb_array_elements(p_faltaram) x ORDER BY 1 LOOP
    razao:=CASE item.motivo WHEN 'nao_pronto' THEN 'Pedido não estava pronto na retirada'
      WHEN 'nao_encontrado' THEN 'Pacote não encontrado na retirada' WHEN 'danificado' THEN 'Pacote danificado na retirada' END;
    IF razao IS NULL THEN RAISE EXCEPTION 'Informe por que o pacote faltou'; END IF;
    SELECT * INTO e FROM public.entregas WHERE id=item.id AND empresa_id=dono.empresa_id AND motorista_id=dono.motorista_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não aceito ou acesso negado'; END IF;
    SELECT * INTO f FROM public.pedidos_fluxo WHERE entrega_id=item.id;
    -- Resposta perdida no sinal fraco: repetir não registra duas vezes.
    IF e.status='tentativa_falha' AND e.rota_id IS NULL AND f.retirado_em IS NULL THEN CONTINUE; END IF;
    IF f.etapa IS DISTINCT FROM 'aguardando_retirada' OR e.status NOT IN ('pendente','atribuida','em_transito') THEN RAISE EXCEPTION 'Pedidos alterados; atualize'; END IF;
    IF e.rota_id IS NOT NULL AND NOT e.rota_id=ANY(rotas) THEN rotas:=rotas||e.rota_id; END IF;
    UPDATE public.pedidos_fluxo SET etapa='liberado' WHERE entrega_id=e.id;
    UPDATE public.entregas SET status='tentativa_falha',rota_id=NULL,data_hora_entrega=now(),updated_at=now() WHERE id=e.id;
    -- Tempo zero e sem mexer nas médias do cliente: ninguém foi até o endereço.
    INSERT INTO public.historico_atendimentos(entrega_id,cliente_endereco_id,motorista_id,tempo_total_minutos,data_hora_chegada,data_hora_conclusao,sucesso,motivo_falha)
    VALUES(e.id,e.cliente_endereco_id,e.motorista_id,0,now(),now(),false,razao);
  END LOOP;
  IF cardinality(recebidos)>0 THEN PERFORM public.confirmar_retirada_pedidos(recebidos); END IF;
  FOREACH rota IN ARRAY rotas LOOP PERFORM ec_private.reorganizar_rota(rota); END LOOP;
  RETURN jsonb_build_object('sucesso',true);
END $$;
REVOKE ALL ON FUNCTION public.conferir_retirada_pedidos(uuid[],jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.conferir_retirada_pedidos(uuid[],jsonb) TO authenticated;

-- A gestão desiste de um pedido que já está com o motorista, até ele marcar a chegada.
CREATE OR REPLACE FUNCTION public.cancelar_pedido_com_motorista(p_entrega_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.entregas%ROWTYPE; com_ele boolean; aceito boolean; rota uuid; pacote boolean;
BEGIN
  SELECT * INTO e FROM public.entregas WHERE id=p_entrega_id;
  IF NOT FOUND OR auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(e.empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para esta entrega.' USING ERRCODE='42501'; END IF;
  -- Mesma trava do aceite e da retirada: os dois não acontecem ao mesmo tempo.
  PERFORM pg_advisory_xact_lock(hashtextextended(e.empresa_id::text||':'||e.motorista_id::text,0));
  SELECT * INTO e FROM public.entregas WHERE id=p_entrega_id FOR UPDATE;
  IF e.status='cancelada' THEN RETURN jsonb_build_object('sucesso',true); END IF;
  IF e.status NOT IN ('pendente','atribuida','em_transito') THEN RAISE EXCEPTION 'Este pedido já foi finalizado. Atualize a lista.' USING ERRCODE='P0001'; END IF;
  IF e.chegada_em IS NOT NULL THEN RAISE EXCEPTION 'O motorista já chegou neste endereço. Fale com ele antes de cancelar.' USING ERRCODE='P0001'; END IF;
  IF EXISTS(SELECT 1 FROM public.entregas x WHERE x.coleta_origem_id=e.id AND x.empresa_id=e.empresa_id AND x.status NOT IN ('entregue','tentativa_falha','cancelada')) THEN
    RAISE EXCEPTION 'Há uma entrega esperando esta coleta. Cancele a entrega primeiro.' USING ERRCODE='P0001'; END IF;
  SELECT COALESCE(bool_and(etapa='liberado'),true),COALESCE(bool_and(etapa<>'ofertado'),true) INTO com_ele,aceito FROM public.pedidos_fluxo WHERE entrega_id=e.id;
  -- Pacote na mão dele: entrega já retirada e, se depende de coleta, com a coleta feita.
  pacote:=com_ele AND e.tipo_tarefa='entrega' AND (e.coleta_origem_id IS NULL OR EXISTS(SELECT 1 FROM public.entregas c WHERE c.id=e.coleta_origem_id AND c.status='entregue'));
  rota:=e.rota_id;
  UPDATE public.pedidos_fluxo SET etapa='liberado' WHERE entrega_id=e.id AND etapa<>'liberado';
  -- Pacote que já está com o motorista continua visível na rota dele, como cancelado.
  UPDATE public.entregas SET status='cancelada',rota_id=CASE WHEN com_ele THEN rota_id END,updated_at=now() WHERE id=e.id;
  IF rota IS NOT NULL THEN PERFORM ec_private.reorganizar_rota(rota); END IF;
  -- Pedido que ele nem aceitou só some da lista; não há o que avisar.
  IF rota IS NOT NULL AND aceito THEN PERFORM ec_private.avisar_cancelamento(e.id,rota,pacote); END IF;
  RETURN jsonb_build_object('sucesso',true);
END $$;
REVOKE ALL ON FUNCTION public.cancelar_pedido_com_motorista(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancelar_pedido_com_motorista(uuid) TO authenticated;
