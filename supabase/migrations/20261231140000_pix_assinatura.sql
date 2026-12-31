-- Plano pago por Pix, um mês de cada vez. O QR Code é gerado pelo Mercado Pago; aqui fica só o que o painel precisa mostrar e conferir.
CREATE TABLE IF NOT EXISTS ec_private.pix_assinatura (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES ec_private.assinaturas_empresas(empresa_id) ON DELETE CASCADE,
  pagamento_id text UNIQUE, qr text, qr_imagem text,
  status text NOT NULL DEFAULT 'criado',
  valor numeric(10,2) NOT NULL DEFAULT 149.90 CHECK(valor=149.90),
  criado_em timestamptz NOT NULL DEFAULT now(), expira_em timestamptz,
  aprovado_em timestamptz, atualizado_em timestamptz, cobertura_ate timestamptz, conferido_em timestamptz
);
CREATE INDEX IF NOT EXISTS pix_assinatura_empresa ON ec_private.pix_assinatura(empresa_id,criado_em DESC);
ALTER TABLE ec_private.pix_assinatura ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ec_private.pix_assinatura FROM PUBLIC,anon,authenticated;

-- Único lugar que decide até quando está pago: o maior prazo entre cartão e Pix.
CREATE OR REPLACE FUNCTION ec_private.recalcular_acesso_pago(p_empresa_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  UPDATE ec_private.assinaturas_empresas a SET (pago_ate,suspensa)=(
    SELECT max(x.cobertura_ate) FILTER(WHERE x.status IN ('approved','in_mediation')),coalesce(bool_or(x.status='charged_back'),false) FROM (
      SELECT p.status,p.cobertura_ate FROM ec_private.pagamentos_assinatura p JOIN ec_private.checkouts_assinatura c ON c.id=p.checkout_id WHERE c.empresa_id=p_empresa_id
      UNION ALL SELECT p.status,p.cobertura_ate FROM ec_private.pix_assinatura p WHERE p.empresa_id=p_empresa_id) x)
  WHERE a.empresa_id=p_empresa_id;
$$;
REVOKE ALL ON FUNCTION ec_private.recalcular_acesso_pago(uuid) FROM PUBLIC,anon,authenticated;

-- De onde vem o acesso atual: cartão que cobra sozinho, último mês pago por Pix, ou nenhum.
CREATE OR REPLACE FUNCTION ec_private.assinatura_forma(p_empresa_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT CASE WHEN EXISTS(SELECT 1 FROM ec_private.checkouts_assinatura c WHERE c.empresa_id=p_empresa_id AND c.ativo AND c.estado_provedor='authorized') THEN 'cartao'
    WHEN EXISTS(SELECT 1 FROM ec_private.assinaturas_empresas a JOIN ec_private.pix_assinatura p ON p.empresa_id=a.empresa_id AND p.cobertura_ate=a.pago_ate AND p.status IN ('approved','in_mediation')
      WHERE a.empresa_id=p_empresa_id) THEN 'pix' END;
$$;
REVOKE ALL ON FUNCTION ec_private.assinatura_forma(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION ec_private.assinatura_acesso_ate(p_empresa_id uuid)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT greatest(a.teste_fim,a.pago_ate)+CASE WHEN ec_private.assinatura_forma(a.empresa_id) IS NOT NULL THEN interval '5 days' ELSE interval '0' END
  FROM ec_private.assinaturas_empresas a WHERE a.empresa_id=p_empresa_id;
$$;
REVOKE ALL ON FUNCTION ec_private.assinatura_acesso_ate(uuid) FROM PUBLIC,anon,authenticated;

-- Por que não oferecer Pix agora (NULL = pode). Evita pagar duas vezes o mesmo mês.
CREATE OR REPLACE FUNCTION ec_private.pix_assinatura_bloqueio(p_empresa_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a ec_private.assinaturas_empresas%ROWTYPE; ultimo text;
BEGIN
  SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p_empresa_id;
  IF NOT FOUND THEN RETURN 'Esta empresa não tem cobrança de plano.'; END IF;
  IF a.suspensa THEN RETURN 'Assinatura suspensa. Fale com o suporte.'; END IF;
  IF ec_private.assinatura_forma(p_empresa_id)='cartao' THEN
    SELECT p.status INTO ultimo FROM ec_private.pagamentos_assinatura p JOIN ec_private.checkouts_assinatura c ON c.id=p.checkout_id
      WHERE c.empresa_id=p_empresa_id AND c.ativo ORDER BY p.atualizado_em DESC,p.pagamento_id DESC LIMIT 1;
    IF ultimo IS DISTINCT FROM 'rejected' AND greatest(a.teste_fim,a.pago_ate)>now()-interval '1 day' THEN RETURN 'Seu plano já é cobrado no cartão.'; END IF;
  END IF;
  IF a.pago_ate>now()+interval '10 days' THEN RETURN 'Seu plano já está pago. O próximo Pix abre 10 dias antes de vencer.'; END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ec_private.pix_assinatura_bloqueio(uuid) FROM PUBLIC,anon,authenticated;

-- Um Pix aberto por empresa: abrir a tela de novo mostra o mesmo código enquanto ele valer.
CREATE OR REPLACE FUNCTION public.preparar_pix_assinatura(p_empresa_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a ec_private.assinaturas_empresas%ROWTYPE; p ec_private.pix_assinatura%ROWTYPE; email text; motivo text;
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
  SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p_empresa_id FOR UPDATE;
  motivo:=ec_private.pix_assinatura_bloqueio(p_empresa_id);
  IF motivo IS NOT NULL THEN RAISE EXCEPTION '%',motivo USING ERRCODE='22023'; END IF;
  SELECT u.email INTO email FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL;
  IF email IS NULL THEN RAISE EXCEPTION 'Confirme seu e-mail.' USING ERRCODE='42501'; END IF;
  SELECT * INTO p FROM ec_private.pix_assinatura WHERE empresa_id=p_empresa_id AND status='pending' AND expira_em>now()+interval '10 minutes' ORDER BY criado_em DESC LIMIT 1;
  IF NOT FOUND THEN
    -- Pedido que nem chegou a virar código: tenta com a mesma chave por 10 minutos e depois é descartado.
    DELETE FROM ec_private.pix_assinatura WHERE empresa_id=p_empresa_id AND pagamento_id IS NULL AND criado_em<now()-interval '10 minutes';
    SELECT * INTO p FROM ec_private.pix_assinatura WHERE empresa_id=p_empresa_id AND pagamento_id IS NULL ORDER BY criado_em DESC LIMIT 1;
    IF NOT FOUND THEN INSERT INTO ec_private.pix_assinatura(empresa_id) VALUES(p_empresa_id) RETURNING * INTO p; END IF;
  END IF;
  RETURN jsonb_build_object('id',p.id,'pagamento_id',p.pagamento_id,'qr',p.qr,'qr_imagem',p.qr_imagem,'expira_em',p.expira_em,'email',email,'valor',a.valor_mensal,'ambiente',a.ambiente_pagamento);
END $$;
REVOKE ALL ON FUNCTION public.preparar_pix_assinatura(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preparar_pix_assinatura(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.consultar_pix_assinatura(p_empresa_id uuid,p_pix_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
  SELECT jsonb_build_object('id',p.id,'pagamento_id',p.pagamento_id,'ambiente',a.ambiente_pagamento) INTO r
  FROM ec_private.pix_assinatura p JOIN ec_private.assinaturas_empresas a ON a.empresa_id=p.empresa_id WHERE p.id=p_pix_id AND p.empresa_id=p_empresa_id AND p.pagamento_id IS NOT NULL;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.consultar_pix_assinatura(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consultar_pix_assinatura(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.vincular_pix_assinatura(p_id uuid,p_pagamento_id text,p_qr text,p_qr_imagem text,p_expira_em timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
  IF p_pagamento_id IS NULL OR p_pagamento_id !~ '^[0-9]{1,30}$' OR coalesce(length(p_qr),0) NOT BETWEEN 20 AND 1000 OR coalesce(length(p_qr_imagem),0) NOT BETWEEN 100 AND 100000 OR p_expira_em IS NULL THEN
    RAISE EXCEPTION 'Resposta de Pix inválida.' USING ERRCODE='22023'; END IF;
  UPDATE ec_private.pix_assinatura SET pagamento_id=p_pagamento_id,qr=p_qr,qr_imagem=p_qr_imagem,expira_em=p_expira_em,status=CASE WHEN status='criado' THEN 'pending' ELSE status END
  WHERE id=p_id AND (pagamento_id IS NULL OR pagamento_id=p_pagamento_id);
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.vincular_pix_assinatura(uuid,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_pix_assinatura(uuid,text,text,text,timestamptz) TO service_role;

-- Só um pagamento aprovado e conferido no Mercado Pago libera o mês. Repetir o aviso não soma outro.
CREATE OR REPLACE FUNCTION public.registrar_pix_assinatura(p_id uuid,p_pagamento_id text,p_status text,p_valor numeric,p_moeda text,p_aprovado_em timestamptz,p_atualizado_em timestamptz,p_ambiente text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p ec_private.pix_assinatura%ROWTYPE; a ec_private.assinaturas_empresas%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
  IF p_valor IS DISTINCT FROM 149.90 OR p_moeda IS DISTINCT FROM 'BRL' OR p_atualizado_em IS NULL OR p_atualizado_em>now()+interval '5 minutes'
    OR p_status IS NULL OR p_status NOT IN ('approved','pending','in_process','in_mediation','rejected','cancelled','refunded','charged_back')
    OR (p_status='approved' AND (p_aprovado_em IS NULL OR p_aprovado_em>now()+interval '5 minutes')) THEN
    RAISE EXCEPTION 'Pagamento incompatível com o plano.' USING ERRCODE='22023'; END IF;
  SELECT * INTO p FROM ec_private.pix_assinatura WHERE id=p_id AND pagamento_id=p_pagamento_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pix não vinculado a esta empresa.' USING ERRCODE='42501'; END IF;
  -- Mesma trava do cartão: dois avisos ao mesmo tempo não somam sobre o mesmo prazo.
  SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p.empresa_id FOR UPDATE;
  SELECT * INTO p FROM ec_private.pix_assinatura WHERE id=p_id FOR UPDATE;
  IF p_ambiente IS DISTINCT FROM a.ambiente_pagamento THEN RAISE EXCEPTION 'O ambiente do pagamento não corresponde ao cadastro.' USING ERRCODE='42501'; END IF;
  IF p.atualizado_em>=p_atualizado_em THEN RETURN true; END IF;
  UPDATE ec_private.pix_assinatura SET status=p_status,aprovado_em=coalesce(p_aprovado_em,aprovado_em),atualizado_em=p_atualizado_em,
    cobertura_ate=CASE WHEN p_status='approved' AND cobertura_ate IS NULL THEN greatest(p_aprovado_em,a.pago_ate,a.teste_fim)+interval '1 month' ELSE cobertura_ate END,
    qr=CASE WHEN p_status IN ('pending','in_process') THEN qr END,qr_imagem=CASE WHEN p_status IN ('pending','in_process') THEN qr_imagem END
  WHERE id=p_id;
  PERFORM ec_private.recalcular_acesso_pago(p.empresa_id);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.registrar_pix_assinatura(uuid,text,text,numeric,text,timestamptz,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_pix_assinatura(uuid,text,text,numeric,text,timestamptz,timestamptz,text) TO service_role;

-- Aviso perdido: Pix aberto é conferido de hora em hora por 3 dias; o já pago, uma vez por dia (devolução ou contestação).
CREATE OR REPLACE FUNCTION public.reivindicar_pix_para_conferir(p_ambiente text,p_limite integer DEFAULT 20)
RETURNS TABLE(pix_id uuid,pagamento_id text) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
  RETURN QUERY WITH vez AS (
    SELECT p.id FROM ec_private.pix_assinatura p JOIN ec_private.assinaturas_empresas a ON a.empresa_id=p.empresa_id
    WHERE p.pagamento_id IS NOT NULL AND a.ambiente_pagamento=p_ambiente AND (
      (p.status IN ('pending','in_process') AND p.criado_em>now()-interval '3 days' AND (p.conferido_em IS NULL OR p.conferido_em<now()-interval '50 minutes'))
      OR (p.status IN ('approved','in_mediation') AND p.cobertura_ate>now() AND (p.conferido_em IS NULL OR p.conferido_em<now()-interval '23 hours')))
    ORDER BY p.conferido_em NULLS FIRST,p.id LIMIT greatest(1,least(coalesce(p_limite,20),50)) FOR UPDATE OF p SKIP LOCKED)
  UPDATE ec_private.pix_assinatura p SET conferido_em=now() FROM vez WHERE p.id=vez.id RETURNING p.id,p.pagamento_id;
END $$;
REVOKE ALL ON FUNCTION public.reivindicar_pix_para_conferir(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reivindicar_pix_para_conferir(text,integer) TO service_role;

-- O mesmo aviso "payment" serve ao cartão e ao Pix; aqui se descobre de qual é.
CREATE OR REPLACE FUNCTION public.obter_contexto_pagamento_assinatura(p_pagamento_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
  SELECT jsonb_build_object('checkout_id',c.id,'preapproval_id',c.preapproval_id) INTO result
  FROM ec_private.pagamentos_assinatura p JOIN ec_private.checkouts_assinatura c ON c.id=p.checkout_id WHERE p.pagamento_id=p_pagamento_id;
  IF result IS NULL THEN SELECT jsonb_build_object('pix_id',p.id) INTO result FROM ec_private.pix_assinatura p WHERE p.pagamento_id=p_pagamento_id; END IF;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.obter_contexto_pagamento_assinatura(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.obter_contexto_pagamento_assinatura(text) TO service_role;

CREATE OR REPLACE FUNCTION public.registrar_pagamento_assinatura(
 p_checkout_id uuid,p_preapproval_id text,p_pagamento_id text,p_status text,p_valor numeric,
 p_moeda text,p_aprovado_em timestamptz,p_atualizado_em timestamptz,p_ambiente text DEFAULT 'production')
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c ec_private.checkouts_assinatura%ROWTYPE; a ec_private.assinaturas_empresas%ROWTYPE;
 payment ec_private.pagamentos_assinatura%ROWTYPE; coverage timestamptz;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
 IF p_valor IS DISTINCT FROM 149.90 OR p_moeda IS DISTINCT FROM 'BRL'
  OR p_pagamento_id IS NULL OR p_pagamento_id !~ '^[0-9]{1,30}$'
  OR p_status IS NULL OR p_status NOT IN ('approved','pending','in_process','rejected','cancelled','refunded','charged_back')
  OR p_atualizado_em IS NULL OR p_atualizado_em>now()+interval '5 minutes' THEN
  RAISE EXCEPTION 'Pagamento incompatível com o plano.' USING ERRCODE='22023'; END IF;
 SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE id=p_checkout_id AND preapproval_id=p_preapproval_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assinatura não vinculada a esta empresa.' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=c.empresa_id FOR UPDATE;
 IF p_ambiente IS DISTINCT FROM a.ambiente_pagamento THEN
  RAISE EXCEPTION 'O ambiente do pagamento não corresponde ao cadastro.' USING ERRCODE='42501'; END IF;
 SELECT * INTO payment FROM ec_private.pagamentos_assinatura WHERE pagamento_id=p_pagamento_id;
 IF FOUND THEN
  IF payment.checkout_id<>c.id THEN RAISE EXCEPTION 'Pagamento já vinculado a outro cadastro.' USING ERRCODE='42501'; END IF;
  IF payment.atualizado_em>=p_atualizado_em THEN RETURN true; END IF;
  coverage:=payment.cobertura_ate;
 END IF;
 IF p_status='approved' THEN
  IF p_aprovado_em IS NULL OR p_aprovado_em>now()+interval '5 minutes' THEN
   RAISE EXCEPTION 'Confirmação de pagamento inválida.' USING ERRCODE='22023'; END IF;
  IF coverage IS NULL THEN coverage:=greatest(p_aprovado_em,a.pago_ate,a.teste_fim)+interval '1 month'; END IF;
 END IF;
 INSERT INTO ec_private.pagamentos_assinatura(pagamento_id,checkout_id,status,aprovado_em,atualizado_em,cobertura_ate,valor)
 VALUES(p_pagamento_id,c.id,p_status,p_aprovado_em,p_atualizado_em,coverage,p_valor)
 ON CONFLICT(pagamento_id) DO UPDATE SET status=excluded.status,aprovado_em=excluded.aprovado_em,
  atualizado_em=excluded.atualizado_em,cobertura_ate=excluded.cobertura_ate;
 PERFORM ec_private.recalcular_acesso_pago(c.empresa_id);
 RETURN true;
END;
$$;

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
