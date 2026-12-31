-- O sistema confere sozinho as mensalidades no Mercado Pago e dá uns dias de tolerância a quem já contratou.
ALTER TABLE ec_private.checkouts_assinatura ADD COLUMN IF NOT EXISTS conferido_em timestamptz;

-- Até quando a empresa opera. Contratação ativa ganha 5 dias: a cobrança demora e o cartão recusado tem novas tentativas.
-- Teste sem contratação e contratação cancelada não têm tolerância.
CREATE OR REPLACE FUNCTION ec_private.assinatura_acesso_ate(p_empresa_id uuid)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT greatest(a.teste_fim,a.pago_ate)+CASE WHEN EXISTS(SELECT 1 FROM ec_private.checkouts_assinatura c
    WHERE c.empresa_id=a.empresa_id AND c.ativo AND c.estado_provedor='authorized') THEN interval '5 days' ELSE interval '0' END
  FROM ec_private.assinaturas_empresas a WHERE a.empresa_id=p_empresa_id;
$$;
REVOKE ALL ON FUNCTION ec_private.assinatura_acesso_ate(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION ec_private.empresa_assinatura_liberada(p_empresa_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT NOT EXISTS(SELECT 1 FROM ec_private.assinaturas_empresas a WHERE a.empresa_id=p_empresa_id)
    OR EXISTS(SELECT 1 FROM ec_private.assinaturas_empresas a WHERE a.empresa_id=p_empresa_id
      AND NOT a.suspensa AND ec_private.assinatura_acesso_ate(a.empresa_id)>now());
$$;
REVOKE ALL ON FUNCTION ec_private.empresa_assinatura_liberada(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.obter_minha_assinatura(p_empresa_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a ec_private.assinaturas_empresas%ROWTYPE; c ec_private.checkouts_assinatura%ROWTYPE; used integer; active_drivers integer; liberada boolean; ultimo text;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.empresa_membros m WHERE m.empresa_id=p_empresa_id
    AND m.user_id=auth.uid() AND m.status='aprovado') THEN
    RAISE EXCEPTION 'Acesso negado a esta empresa.' USING ERRCODE='42501'; END IF;
  SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p_empresa_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('legado',true,'operacional',true,'servidor_em',now()); END IF;
  liberada:=ec_private.empresa_assinatura_liberada(p_empresa_id);
  SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE empresa_id=p_empresa_id AND ativo;
  SELECT status INTO ultimo FROM ec_private.pagamentos_assinatura WHERE checkout_id=c.id ORDER BY atualizado_em DESC,pagamento_id DESC LIMIT 1;
  SELECT coalesce(atendimentos,0) INTO used FROM ec_private.uso_plano
  WHERE empresa_id=p_empresa_id AND mes=date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date;
  SELECT count(*) INTO active_drivers FROM public.motoristas WHERE empresa_id=p_empresa_id AND ativo;
  RETURN jsonb_build_object('legado',false,'operacional',liberada,
    'estado',CASE WHEN a.suspensa THEN 'suspensa' WHEN a.pago_ate>now() THEN 'ativa' WHEN a.teste_fim>now() THEN 'teste' WHEN liberada THEN 'tolerancia' ELSE 'expirada' END,
    'teste_fim',a.teste_fim,'pago_ate',a.pago_ate,'acesso_ate',ec_private.assinatura_acesso_ate(p_empresa_id),'servidor_em',now(),
    'dias_restantes',greatest(0,ceil(extract(epoch FROM (greatest(a.teste_fim,a.pago_ate)-now()))/86400)),
    'valor_mensal',a.valor_mensal,'limite_motoristas',a.limite_motoristas,'limite_atendimentos',a.limite_atendimentos,
    'atendimentos_mes',coalesce(used,0),'motoristas_ativos',active_drivers,
    'checkout_estado',c.estado_provedor,'checkout_pendente',c.preapproval_id IS NOT NULL AND c.estado_provedor='pending',
    'cobranca_inicio',c.inicio_cobranca,'proxima_cobranca',c.proxima_cobranca,'pagamento_estado',ultimo);
END $$;
REVOKE ALL ON FUNCTION public.obter_minha_assinatura(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.obter_minha_assinatura(uuid) TO authenticated;

-- Quem conferir agora: todos uma vez por dia; de hora em hora, quem acabou de contratar ou está perto do vencimento.
CREATE OR REPLACE FUNCTION public.reivindicar_assinaturas_para_conferir(p_ambiente text,p_limite integer DEFAULT 20)
RETURNS TABLE(checkout_id uuid,preapproval_id text) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
  RETURN QUERY WITH vez AS (
    SELECT c.id FROM ec_private.checkouts_assinatura c JOIN ec_private.assinaturas_empresas a ON a.empresa_id=c.empresa_id
    WHERE c.ativo AND c.preapproval_id IS NOT NULL AND c.estado_provedor<>'cancelled' AND a.ambiente_pagamento=p_ambiente
      AND (c.conferido_em IS NULL OR c.conferido_em<now()-interval '23 hours'
        OR (c.conferido_em<now()-interval '50 minutes' AND (c.criado_em>now()-interval '2 days'
          OR greatest(a.teste_fim,a.pago_ate) BETWEEN now()-interval '15 days' AND now()+interval '2 hours')))
    ORDER BY c.conferido_em NULLS FIRST,c.id LIMIT greatest(1,least(coalesce(p_limite,20),50)) FOR UPDATE OF c SKIP LOCKED)
  UPDATE ec_private.checkouts_assinatura c SET conferido_em=now() FROM vez WHERE c.id=vez.id RETURNING c.id,c.preapproval_id;
END $$;
REVOKE ALL ON FUNCTION public.reivindicar_assinaturas_para_conferir(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reivindicar_assinaturas_para_conferir(text,integer) TO service_role;

-- Usa o mesmo segredo interno do serviço de avisos: ele nunca sai do servidor.
CREATE OR REPLACE FUNCTION ec_private.conferir_assinaturas()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE segredo text;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL OR to_regnamespace('net') IS NULL THEN RETURN; END IF;
  EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name=$1 LIMIT 1' INTO segredo USING 'entregacondo_push_worker';
  IF segredo IS NULL OR length(segredo)<32 THEN RETURN; END IF;
  EXECUTE 'SELECT net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 60000)'
  USING 'https://vblwuvhdqgzdjnoscyqo.supabase.co/functions/v1/assinatura-conferir',jsonb_build_object('Content-Type','application/json','x-push-worker-secret',segredo),'{}'::jsonb;
END $$;
REVOKE ALL ON FUNCTION ec_private.conferir_assinaturas() FROM PUBLIC,anon,authenticated;
DO $$ BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE 'SELECT cron.schedule($1,$2,$3)' USING 'entregacondo-conferir-assinaturas','17 * * * *','SELECT ec_private.conferir_assinaturas();';
  END IF;
END $$;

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
