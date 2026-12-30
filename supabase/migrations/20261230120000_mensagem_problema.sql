-- Texto que vai pronto no WhatsApp quando ninguém recebe a entrega. NULL: texto padrão do painel.
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS mensagem_problema text
  CHECK (mensagem_problema IS NULL OR char_length(mensagem_problema) BETWEEN 10 AND 600);

CREATE OR REPLACE FUNCTION public.configurar_mensagem_problema(p_empresa_id uuid, p_texto text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_texto text := NULLIF(btrim(p_texto), '');
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Apenas a gestão da empresa pode alterar a mensagem.' USING ERRCODE = '42501';
  END IF;
  IF char_length(v_texto) NOT BETWEEN 10 AND 600 THEN
    RETURN jsonb_build_object('sucesso', false, 'mensagem', 'A mensagem precisa ter entre 10 e 600 letras.');
  END IF;
  UPDATE public.empresas SET mensagem_problema = v_texto WHERE id = p_empresa_id;
  RETURN jsonb_build_object('sucesso', FOUND);
END $$;
REVOKE ALL ON FUNCTION public.configurar_mensagem_problema(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.configurar_mensagem_problema(uuid, text) TO authenticated;
