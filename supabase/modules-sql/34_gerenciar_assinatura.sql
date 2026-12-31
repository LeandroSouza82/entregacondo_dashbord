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
