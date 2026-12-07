-- Ponto de partida (sede) gravado na empresa, não só no navegador.
-- Antes ficava apenas no localStorage: outro aparelho ou navegador limpo
-- voltava para o padrão fixo no código (Centro de Florianópolis).
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS ponto_partida_endereco text CHECK (ponto_partida_endereco IS NULL OR char_length(ponto_partida_endereco) BETWEEN 3 AND 300),
  ADD COLUMN IF NOT EXISTS ponto_partida_lat double precision CHECK (ponto_partida_lat IS NULL OR ponto_partida_lat BETWEEN -34 AND 6),
  ADD COLUMN IF NOT EXISTS ponto_partida_lng double precision CHECK (ponto_partida_lng IS NULL OR ponto_partida_lng BETWEEN -74 AND -34),
  ADD COLUMN IF NOT EXISTS ponto_partida_atualizado_em timestamptz;

CREATE OR REPLACE FUNCTION public.configurar_ponto_partida_empresa(
  p_empresa_id uuid, p_endereco text, p_lat double precision, p_lng double precision
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.fn_usuario_e_gestor_empresa(p_empresa_id, auth.uid()) THEN
    RAISE EXCEPTION 'Apenas a gestão da empresa pode alterar a sede.' USING ERRCODE = '42501';
  END IF;
  IF p_endereco IS NULL OR char_length(btrim(p_endereco)) NOT BETWEEN 3 AND 300
     OR p_lat IS NULL OR p_lng IS NULL OR p_lat NOT BETWEEN -34 AND 6 OR p_lng NOT BETWEEN -74 AND -34 THEN
    RETURN jsonb_build_object('sucesso', false, 'mensagem', 'Endereço ou coordenadas inválidos para a sede.');
  END IF;
  UPDATE public.empresas
     SET ponto_partida_endereco = btrim(p_endereco), ponto_partida_lat = p_lat, ponto_partida_lng = p_lng,
         ponto_partida_atualizado_em = now()
   WHERE id = p_empresa_id AND ativa;
  RETURN jsonb_build_object('sucesso', FOUND);
END $$;
REVOKE ALL ON FUNCTION public.configurar_ponto_partida_empresa(uuid, text, double precision, double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.configurar_ponto_partida_empresa(uuid, text, double precision, double precision) TO authenticated;
