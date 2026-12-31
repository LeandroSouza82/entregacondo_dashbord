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
