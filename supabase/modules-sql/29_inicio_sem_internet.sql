-- Rota iniciada sem internet: vale a hora em que o motorista tocou em "Iniciar rota", não a hora em que o sinal voltou.
-- As permissões e travas continuam todas em iniciar_rota; aqui só a hora é corrigida, na mesma transação.
CREATE OR REPLACE FUNCTION public.iniciar_rota_em(p_rota_id uuid,p_iniciada_em timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
  r:=public.iniciar_rota(p_rota_id);
  -- Só quem realmente iniciou agora muda a hora. Relógio errado no celular nunca passa do agora nem de antes da rota existir.
  IF r->>'codigo'='ROTA_INICIADA' AND p_iniciada_em IS NOT NULL THEN
    UPDATE public.rotas_planejadas SET iniciada_em=GREATEST(created_at,LEAST(p_iniciada_em,now())) WHERE id=p_rota_id;
  END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.iniciar_rota_em(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.iniciar_rota_em(uuid,timestamptz) TO authenticated;
