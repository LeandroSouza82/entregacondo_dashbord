-- Diz à gestão quais motoristas ativos têm algum celular com os avisos de rota ligados.
-- Só leitura: não expõe aparelho nem token.
CREATE OR REPLACE FUNCTION public.avisos_dos_motoristas(p_empresa_id uuid)
RETURNS TABLE(motorista_id uuid, avisos_ligados boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Apenas a gestão da empresa pode consultar os avisos.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT m.id, EXISTS (
      SELECT 1 FROM public.push_dispositivos d
      WHERE d.user_id = m.user_id AND d.empresa_id = m.empresa_id AND d.ativo AND d.token IS NOT NULL
    )
    FROM public.motoristas m
    WHERE m.empresa_id = p_empresa_id AND m.ativo;
END $$;
REVOKE ALL ON FUNCTION public.avisos_dos_motoristas(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.avisos_dos_motoristas(uuid) TO authenticated;
