-- Cancelar a assinatura e trocar o cartão pelo painel (módulo 34) e ajustes para não cobrar período já pago.
ALTER TABLE ec_private.checkouts_assinatura ADD COLUMN IF NOT EXISTS substitui uuid REFERENCES ec_private.checkouts_assinatura(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION public.preparar_checkout_assinatura(p_empresa_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a ec_private.assinaturas_empresas%ROWTYPE; c ec_private.checkouts_assinatura%ROWTYPE; email text; inicio timestamptz;
BEGIN
 IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
  RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p_empresa_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Esta empresa não possui uma assinatura comercial.' USING ERRCODE='22023'; END IF;
 IF a.suspensa THEN RAISE EXCEPTION 'Assinatura suspensa. Consulte o suporte.' USING ERRCODE='42501'; END IF;
 SELECT u.email INTO email FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL;
 IF email IS NULL THEN RAISE EXCEPTION 'Confirme seu e-mail.' USING ERRCODE='42501'; END IF;
 SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE empresa_id=p_empresa_id AND ativo;
 IF a.pago_ate>now() AND c.estado_provedor IN ('authorized','paused') THEN
  RAISE EXCEPTION 'Sua assinatura paga já está ativa.' USING ERRCODE='22023'; END IF;
 -- O que já foi pago (ou o teste) termina antes da primeira cobrança no cartão.
 IF greatest(a.teste_fim,a.pago_ate)>now() THEN inicio:=greatest(a.teste_fim,a.pago_ate); END IF;
 IF c.estado_provedor='cancelled' OR (c.preapproval_id IS NULL AND inicio>coalesce(c.inicio_cobranca,'-infinity')) THEN
  UPDATE ec_private.checkouts_assinatura SET ativo=false WHERE id=c.id;
  c:=NULL;
 END IF;
 IF c.id IS NULL THEN
  INSERT INTO ec_private.checkouts_assinatura(empresa_id,inicio_cobranca)
  VALUES(p_empresa_id,inicio)
  RETURNING * INTO c;
 END IF;
 RETURN jsonb_build_object('id',c.id,'email',email,'url',c.url,'preapproval_id',c.preapproval_id,
  'valor',a.valor_mensal,'ambiente',a.ambiente_pagamento,'inicio_cobranca',c.inicio_cobranca,
  'estado_provedor',c.estado_provedor,'servidor_em',now(),'renovar',coalesce(inicio>coalesce(c.inicio_cobranca,'-infinity'),false));
END;
$$;

CREATE OR REPLACE FUNCTION public.vincular_checkout_assinatura(p_checkout_id uuid,p_preapproval_id text,p_url text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
 IF p_checkout_id IS NULL OR p_preapproval_id IS NULL OR p_url IS NULL OR p_preapproval_id !~ '^[A-Za-z0-9_-]{1,100}$' OR p_url !~ '^https://(www\.)?mercadopago\.com\.br/' THEN
  RAISE EXCEPTION 'Resposta de checkout inválida.' USING ERRCODE='22023'; END IF;
 UPDATE ec_private.checkouts_assinatura SET preapproval_id=p_preapproval_id,url=p_url
 WHERE id=p_checkout_id AND (ativo OR substitui IS NOT NULL) AND (preapproval_id IS NULL OR preapproval_id=p_preapproval_id);
 RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.sincronizar_assinatura_provedor(
 p_checkout_id uuid,p_preapproval_id text,p_status text,p_atualizado_em timestamptz,
 p_inicio_cobranca timestamptz,p_proxima_cobranca timestamptz,p_ambiente text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c ec_private.checkouts_assinatura%ROWTYPE; a ec_private.assinaturas_empresas%ROWTYPE;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('pending','authorized','paused','cancelled')
 OR p_atualizado_em IS NULL OR p_atualizado_em>now()+interval '5 minutes' THEN
  RAISE EXCEPTION 'Estado da assinatura inválido.' USING ERRCODE='22023'; END IF;
 SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE id=p_checkout_id;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=c.empresa_id FOR UPDATE;
 SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE id=p_checkout_id FOR UPDATE;
 IF c.preapproval_id IS DISTINCT FROM p_preapproval_id OR a.ambiente_pagamento IS DISTINCT FROM p_ambiente THEN
  RAISE EXCEPTION 'Assinatura não vinculada a esta empresa.' USING ERRCODE='42501'; END IF;
 IF c.inicio_cobranca IS NOT NULL AND (p_inicio_cobranca IS NULL OR p_inicio_cobranca<c.inicio_cobranca-interval '1 second') THEN
  RAISE EXCEPTION 'A cobrança não pode antecipar o fim do teste.' USING ERRCODE='22023'; END IF;
 IF c.atualizado_provedor_em IS NOT NULL AND c.atualizado_provedor_em>=p_atualizado_em THEN RETURN true; END IF;
 UPDATE ec_private.checkouts_assinatura SET estado_provedor=p_status,
  atualizado_provedor_em=p_atualizado_em,proxima_cobranca=p_proxima_cobranca WHERE id=c.id;
 -- Cartão novo autorizado: assume agora. O contrato anterior é encerrado no Mercado Pago em seguida.
 IF p_status='authorized' AND NOT c.ativo AND c.substitui IS NOT NULL AND coalesce(c.estado_provedor,'pending')='pending' THEN
  UPDATE ec_private.checkouts_assinatura SET ativo=false WHERE empresa_id=c.empresa_id AND ativo;
  UPDATE ec_private.checkouts_assinatura SET ativo=true WHERE id=c.id;
 END IF;
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.consultar_checkout_assinatura(p_empresa_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c ec_private.checkouts_assinatura%ROWTYPE; a ec_private.assinaturas_empresas%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
  RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p_empresa_id;
 SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE empresa_id=p_empresa_id AND ativo;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('id',c.id,'preapproval_id',c.preapproval_id,'ambiente',a.ambiente_pagamento,'troca',(
  SELECT jsonb_build_object('id',t.id,'preapproval_id',t.preapproval_id) FROM ec_private.checkouts_assinatura t
  WHERE t.empresa_id=p_empresa_id AND NOT t.ativo AND t.substitui=c.id AND t.preapproval_id IS NOT NULL AND t.estado_provedor='pending' ORDER BY t.criado_em DESC LIMIT 1));
END;
$$;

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

-- Cancelar a assinatura e trocar o cartão pelo painel. O número do cartão é digitado somente no Mercado Pago.
CREATE OR REPLACE FUNCTION public.preparar_troca_cartao(p_empresa_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a ec_private.assinaturas_empresas%ROWTYPE; atual ec_private.checkouts_assinatura%ROWTYPE; c ec_private.checkouts_assinatura%ROWTYPE; email text; inicio timestamptz;
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
  SELECT * INTO a FROM ec_private.assinaturas_empresas WHERE empresa_id=p_empresa_id FOR UPDATE;
  SELECT * INTO atual FROM ec_private.checkouts_assinatura WHERE empresa_id=p_empresa_id AND ativo;
  IF a.suspensa THEN RAISE EXCEPTION 'Assinatura suspensa. Entre em contato com o suporte.' USING ERRCODE='22023'; END IF;
  IF atual.id IS NULL OR atual.estado_provedor NOT IN ('authorized','paused') THEN RAISE EXCEPTION 'Não há cartão cadastrado para substituir.' USING ERRCODE='22023'; END IF;
  SELECT u.email INTO email FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL;
  IF email IS NULL THEN RAISE EXCEPTION 'Confirme seu e-mail.' USING ERRCODE='42501'; END IF;
  -- Período já pago não é cobrado outra vez.
  IF greatest(a.teste_fim,a.pago_ate)>now() THEN inicio:=greatest(a.teste_fim,a.pago_ate); END IF;
  SELECT * INTO c FROM ec_private.checkouts_assinatura WHERE empresa_id=p_empresa_id AND NOT ativo AND substitui=atual.id AND estado_provedor='pending'
    AND inicio_cobranca IS NOT DISTINCT FROM inicio ORDER BY criado_em DESC LIMIT 1;
  IF NOT FOUND THEN INSERT INTO ec_private.checkouts_assinatura(empresa_id,inicio_cobranca,ativo,substitui) VALUES(p_empresa_id,inicio,false,atual.id) RETURNING * INTO c; END IF;
  RETURN jsonb_build_object('id',c.id,'email',email,'url',c.url,'preapproval_id',c.preapproval_id,'valor',a.valor_mensal,'ambiente',a.ambiente_pagamento,
    'inicio_cobranca',c.inicio_cobranca,'estado_provedor',c.estado_provedor,'servidor_em',now());
END $$;
REVOKE ALL ON FUNCTION public.preparar_troca_cartao(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preparar_troca_cartao(uuid) TO authenticated;

-- Depois da troca, contratos anteriores ainda abertos no Mercado Pago precisam ser cancelados para não haver duas cobranças.
CREATE OR REPLACE FUNCTION public.contratos_substituidos(p_checkout_id uuid)
RETURNS TABLE(checkout_id uuid,preapproval_id text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT o.id,o.preapproval_id FROM ec_private.checkouts_assinatura c JOIN ec_private.checkouts_assinatura o ON o.empresa_id=c.empresa_id AND o.id<>c.id
    WHERE c.id=p_checkout_id AND c.ativo AND c.estado_provedor='authorized' AND NOT o.ativo AND o.preapproval_id IS NOT NULL AND o.estado_provedor IN ('authorized','paused');
END $$;
REVOKE ALL ON FUNCTION public.contratos_substituidos(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contratos_substituidos(uuid) TO service_role;
