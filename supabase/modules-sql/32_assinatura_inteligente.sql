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
    'cobranca_inicio',c.inicio_cobranca,'proxima_cobranca',c.proxima_cobranca,'pagamento_estado',ultimo,
    'forma',ec_private.assinatura_forma(p_empresa_id),'pix_liberado',ec_private.pix_assinatura_bloqueio(p_empresa_id) IS NULL);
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
    WHERE (c.ativo OR (c.substitui IS NOT NULL AND c.estado_provedor='pending' AND c.criado_em>now()-interval '30 days')) AND c.preapproval_id IS NOT NULL AND c.estado_provedor<>'cancelled' AND a.ambiente_pagamento=p_ambiente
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
