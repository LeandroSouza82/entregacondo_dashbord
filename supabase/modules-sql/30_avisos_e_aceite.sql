-- Rota finalizada sem internet: vale a hora do toque, como no início. As conferências continuam todas em concluir_rota.
CREATE OR REPLACE FUNCTION public.concluir_rota_em(p_rota_id uuid,p_concluida_em timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
  r:=public.concluir_rota(p_rota_id);
  -- Relógio errado no celular nunca passa do agora nem de antes do início da rota.
  IF r->>'codigo'='ROTA_CONCLUIDA' AND p_concluida_em IS NOT NULL THEN
    UPDATE public.rotas_planejadas SET concluida_em=GREATEST(COALESCE(iniciada_em,created_at),LEAST(p_concluida_em,now())) WHERE id=p_rota_id;
  END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.concluir_rota_em(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.concluir_rota_em(uuid,timestamptz) TO authenticated;

-- A gestão cancelou um pedido já aceito: o celular do motorista toca mesmo com o aplicativo fechado.
CREATE OR REPLACE FUNCTION ec_private.avisar_cancelamento(p_entrega uuid,p_rota uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  INSERT INTO public.push_envios(empresa_id,user_id,dispositivo_id,rota_id,evento,tipo,quantidade)
  SELECT r.empresa_id,m.user_id,d.id,r.id,'cancelado:'||p_entrega::text,'pedido_cancelado',1
  FROM public.rotas_planejadas r JOIN public.motoristas m ON m.id=r.motorista_id AND m.empresa_id=r.empresa_id AND m.ativo
  JOIN public.push_dispositivos d ON d.user_id=m.user_id AND d.empresa_id=r.empresa_id AND d.ativo AND d.token IS NOT NULL
  JOIN public.empresa_membros em ON em.empresa_id=r.empresa_id AND em.user_id=m.user_id AND em.motorista_id=m.id AND em.papel='motorista' AND em.status='aprovado'
  WHERE r.id=p_rota ON CONFLICT(evento,dispositivo_id) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION ec_private.avisar_cancelamento(uuid,uuid) FROM PUBLIC,anon,authenticated;
