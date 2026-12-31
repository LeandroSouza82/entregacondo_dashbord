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
  -- É o mesmo atendimento com outro motorista: não gasta o limite do mês de novo.
  UPDATE ec_private.uso_plano SET atendimentos=greatest(0,atendimentos-n)
    WHERE empresa_id=company AND mes=date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date;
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
