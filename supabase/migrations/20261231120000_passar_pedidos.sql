-- Aviso de cancelamento agrupado e pedidos que passam de um motorista para outro.
ALTER TABLE public.push_envios DROP CONSTRAINT push_envios_tipo_check;
ALTER TABLE public.push_envios ADD CONSTRAINT push_envios_tipo_check CHECK(tipo IN ('nova_rota','nova_coleta','pedido_cancelado','cancelado_com_pacote'));

CREATE OR REPLACE FUNCTION public.reivindicar_push_envios(p_limite int DEFAULT 10)
RETURNS TABLE(id uuid,claim_token uuid,token text,rota_id uuid,tipo text,quantidade int,expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.push_envios j SET status=CASE WHEN j.expires_at<=now() THEN 'expirado' ELSE 'cancelado' END,claim_token=NULL,lease_expires_at=NULL
 WHERE j.status IN ('pendente','processando') AND (j.expires_at<=now() OR NOT EXISTS(
 SELECT 1 FROM public.push_dispositivos d JOIN public.rotas_planejadas r ON r.id=j.rota_id AND r.empresa_id=j.empresa_id
 JOIN public.motoristas m ON m.id=r.motorista_id AND m.empresa_id=r.empresa_id AND m.user_id=j.user_id AND m.ativo
 JOIN public.empresas e ON e.id=r.empresa_id AND e.ativa
 JOIN public.empresa_membros em ON em.empresa_id=r.empresa_id AND em.user_id=m.user_id AND em.motorista_id=m.id AND em.status='aprovado' AND em.papel='motorista'
 WHERE d.id=j.dispositivo_id AND d.user_id=j.user_id AND d.empresa_id=j.empresa_id AND d.ativo AND d.token IS NOT NULL AND (r.status IN ('planejada','em_execucao') OR j.tipo IN ('pedido_cancelado','cancelado_com_pacote'))));
 RETURN QUERY WITH chosen AS (
 SELECT j.id FROM public.push_envios j WHERE (j.status='pendente' OR (j.status='processando' AND j.lease_expires_at<now())) AND j.proxima_tentativa<=now() AND j.tentativas<8
 ORDER BY j.created_at,j.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(COALESCE(p_limite,10),25))
 ), claimed AS (
 UPDATE public.push_envios j SET status='processando',claim_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes',tentativas=j.tentativas+1,
 token_enviado=d.token FROM chosen c,public.push_dispositivos d WHERE j.id=c.id AND d.id=j.dispositivo_id RETURNING j.*
 ) SELECT c.id,c.claim_token,c.token_enviado,c.rota_id,c.tipo,c.quantidade,c.expires_at FROM claimed c;
END $$;

-- A gestão tirou um pedido já aceito: o celular do motorista toca mesmo com o aplicativo fechado.
-- Espera uns segundos antes de sair: cancelamentos seguidos viram um aviso só, com a quantidade certa.
CREATE OR REPLACE FUNCTION ec_private.avisar_cancelamento(p_entrega uuid,p_rota uuid,p_com_pacote boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE aparelho record; novo text:=CASE WHEN p_com_pacote THEN 'cancelado_com_pacote' ELSE 'pedido_cancelado' END;
BEGIN
  FOR aparelho IN SELECT r.empresa_id,m.user_id,d.id
    FROM public.rotas_planejadas r JOIN public.motoristas m ON m.id=r.motorista_id AND m.empresa_id=r.empresa_id AND m.ativo
    JOIN public.push_dispositivos d ON d.user_id=m.user_id AND d.empresa_id=r.empresa_id AND d.ativo AND d.token IS NOT NULL
    JOIN public.empresa_membros em ON em.empresa_id=r.empresa_id AND em.user_id=m.user_id AND em.motorista_id=m.id AND em.papel='motorista' AND em.status='aprovado'
    WHERE r.id=p_rota ORDER BY d.id LOOP
    UPDATE public.push_envios SET quantidade=quantidade+1,tipo=CASE WHEN p_com_pacote THEN novo ELSE tipo END
      WHERE rota_id=p_rota AND dispositivo_id=aparelho.id AND status='pendente' AND expires_at>now() AND tipo IN ('pedido_cancelado','cancelado_com_pacote');
    IF NOT FOUND THEN
      INSERT INTO public.push_envios(empresa_id,user_id,dispositivo_id,rota_id,evento,tipo,quantidade,proxima_tentativa)
      VALUES(aparelho.empresa_id,aparelho.user_id,aparelho.id,p_rota,'cancelado:'||p_entrega::text,novo,1,now()+interval '40 seconds')
      ON CONFLICT(evento,dispositivo_id) DO NOTHING;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION ec_private.avisar_cancelamento(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;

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
DROP FUNCTION ec_private.avisar_cancelamento(uuid,uuid);

-- A gestão passa pedidos de um motorista para outro: saem da rota de um e chegam como oferta ao outro. Tudo ou nada.
CREATE OR REPLACE FUNCTION public.passar_pedidos_para_motorista(p_ids uuid[],p_motorista_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ids uuid[]; company uuid; item record; novos jsonb:='{}'; paradas jsonb:='[]'; mapa jsonb:='[]'; n integer:=0; r jsonb;
BEGIN
  SELECT array_agg(DISTINCT x) INTO ids FROM unnest(p_ids) x WHERE x IS NOT NULL;
  IF ids IS NULL OR cardinality(ids)>200 OR p_motorista_id IS NULL THEN RAISE EXCEPTION 'Escolha os pedidos e o motorista.' USING ERRCODE='P0001'; END IF;
  SELECT empresa_id INTO company FROM public.entregas WHERE id=ids[1];
  IF company IS NULL OR auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(company,auth.uid()) IS NOT TRUE
    OR (SELECT count(*) FROM public.entregas WHERE id=ANY(ids) AND empresa_id=company)<>cardinality(ids) THEN
    RAISE EXCEPTION 'Sem permissão para esta entrega.' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.motoristas WHERE id=p_motorista_id AND empresa_id=company AND ativo) THEN
    RAISE EXCEPTION 'Este motorista não está ativo. Escolha outro.' USING ERRCODE='P0001'; END IF;
  -- Trava os motoristas envolvidos sempre na mesma ordem.
  FOR item IN SELECT DISTINCT motorista_id::text m FROM public.entregas WHERE id=ANY(ids) ORDER BY 1 LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(company::text||':'||item.m,0)); END LOOP;
  PERFORM 1 FROM public.entregas WHERE id=ANY(ids) ORDER BY id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.entregas WHERE id=ANY(ids) AND motorista_id=p_motorista_id) THEN
    RAISE EXCEPTION 'Há pedido que já é deste motorista. Escolha outro.' USING ERRCODE='P0001'; END IF;
  IF EXISTS(SELECT 1 FROM public.entregas WHERE id=ANY(ids) AND status NOT IN ('pendente','atribuida','em_transito')) THEN
    RAISE EXCEPTION 'Um dos pedidos já foi finalizado ou mudou. Atualize a lista.' USING ERRCODE='P0001'; END IF;
  -- Coleta e entrega ligadas só andam juntas, enquanto a coleta não foi feita.
  IF EXISTS(SELECT 1 FROM public.entregas e JOIN public.entregas c ON c.id=e.coleta_origem_id AND c.empresa_id=e.empresa_id
    WHERE e.empresa_id=company AND (e.id=ANY(ids))<>(c.id=ANY(ids))
      AND e.status IN ('pendente','atribuida','em_transito') AND c.status IN ('pendente','atribuida','em_transito')) THEN
    RAISE EXCEPTION 'Esta entrega depende de uma coleta. Marque as duas para passar juntas.' USING ERRCODE='P0001'; END IF;
  FOR item IN SELECT id FROM public.entregas WHERE id=ANY(ids) LOOP novos:=novos||jsonb_build_object(item.id::text,gen_random_uuid()); END LOOP;
  FOR item IN SELECT e.*,a.nome_identificador,a.endereco_completo,a.latitude lat,a.longitude lng,a.whatsapp_cliente
    FROM public.entregas e JOIN public.clientes_enderecos a ON a.id=e.cliente_endereco_id
    WHERE e.id=ANY(ids) ORDER BY (e.coleta_origem_id IS NOT NULL),e.ordem_na_rota NULLS LAST,e.id LOOP
    n:=n+1;
    mapa:=mapa||jsonb_build_array(jsonb_build_object('sequencia',n,'id',novos->>item.id::text,'cliente_endereco_id',item.cliente_endereco_id,
      'destinatario',item.destinatario_nome,'nome_local',item.nome_identificador,'endereco_formatado',item.endereco_completo,'tipo_tarefa',item.tipo_tarefa,
      'coordenadas',jsonb_build_object('lat',item.lat,'lng',item.lng)));
    paradas:=paradas||jsonb_build_array(jsonb_build_object('id',novos->>item.id::text,'cliente_endereco_id',item.cliente_endereco_id,'ordem_na_rota',n,
      'codigo_rastreio','','destinatario_nome',item.destinatario_nome,'unidade_apartamento',item.unidade_apartamento,
      'destinatario_telefone',COALESCE(NULLIF(item.whatsapp_cliente,''),item.destinatario_telefone),'tipo_tarefa',item.tipo_tarefa,
      'descricao_outro',item.descricao_outro,'prioridade',item.prioridade,'peso_kg',item.peso_kg,'volumes_qtd',item.volumes_qtd,
      'observacoes_gestor',item.observacoes_gestor,'tempo_atendimento_previsto_min',item.tempo_atendimento_previsto_min,
      'coleta_origem_id',novos->>item.coleta_origem_id::text));
  END LOOP;
  IF n<>cardinality(ids) THEN RAISE EXCEPTION 'Um dos pedidos está sem endereço. Corrija antes de passar.' USING ERRCODE='P0001'; END IF;
  -- A entrega sai antes da coleta dela. As regras e o aviso são os mesmos do cancelamento.
  FOR item IN SELECT id FROM public.entregas WHERE id=ANY(ids) ORDER BY (coleta_origem_id IS NULL),id LOOP
    PERFORM public.cancelar_pedido_com_motorista(item.id); END LOOP;
  r:=public.enviar_pedidos_motorista(jsonb_build_object('empresa_id',company,'motorista_id',p_motorista_id,
    'idempotency_key','passar:'||gen_random_uuid(),'ordem_paradas_json',mapa,'paradas',paradas));
  -- Se o outro não pode receber, nada sai do primeiro.
  IF r->>'sucesso' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION '%',COALESCE(r->>'mensagem','Não foi possível enviar ao outro motorista.') USING ERRCODE='P0001'; END IF;
  -- O horário combinado com o cliente continua valendo.
  UPDATE public.entregas d SET janela_data=o.janela_data,janela_inicio=o.janela_inicio,janela_fim=o.janela_fim
    FROM public.entregas o WHERE o.id=ANY(ids) AND o.janela_data IS NOT NULL AND d.id=(novos->>o.id::text)::uuid;
  INSERT INTO public.ocorrencias_resolvidas(entrega_id,empresa_id,resolucao,nova_entrega_id)
    SELECT x,company,'nova_tentativa',(novos->>x::text)::uuid FROM unnest(ids) x;
  RETURN jsonb_build_object('sucesso',true,'quantidade',n);
END $$;
REVOKE ALL ON FUNCTION public.passar_pedidos_para_motorista(uuid[],uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.passar_pedidos_para_motorista(uuid[],uuid) TO authenticated;
