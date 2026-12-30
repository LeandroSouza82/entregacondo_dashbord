-- Pedido de entrada já com nome, CPF e celular. Ou grava tudo, ou não grava nada.
-- O celular vai para o perfil, de onde a aprovação já lê. Sem ele (app 0.1.36), o perfil não muda.
DROP FUNCTION IF EXISTS public.solicitar_acesso_com_dados(text, text, text);
CREATE OR REPLACE FUNCTION public.solicitar_acesso_com_dados(p_codigo_convite text, p_nome text, p_cpf text, p_celular text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  nome_limpo text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  cpf_limpo text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  celular_limpo text := nullif(regexp_replace(coalesce(p_celular, ''), '\D', '', 'g'), '');
  r jsonb; empresa uuid; aprovado boolean; recusado boolean;
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'NAO_AUTENTICADO', 'mensagem', 'Entre na sua conta.');
  END IF;
  IF length(nome_limpo) NOT BETWEEN 5 AND 100 OR nome_limpo !~ '^\S{2,}( \S+)+$' OR nome_limpo ~ '[0-9@]' THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'NOME_INVALIDO', 'mensagem', 'Escreva o seu nome e sobrenome.');
  END IF;
  IF NOT ec_private.documento_valido('pf', cpf_limpo) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'CPF_INVALIDO', 'mensagem', 'Confira o CPF digitado.');
  END IF;
  IF p_celular IS NOT NULL AND (celular_limpo IS NULL OR celular_limpo !~ '^[1-9][0-9]9[0-9]{8}$') THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'CELULAR_INVALIDO', 'mensagem', 'Confira o celular com DDD.');
  END IF;
  recusado := EXISTS (SELECT 1 FROM public.empresa_membros m JOIN public.empresas e ON e.id = m.empresa_id
    WHERE m.user_id = uid AND m.status = 'rejeitado' AND upper(btrim(e.codigo_convite)) = upper(btrim(p_codigo_convite)));
  BEGIN
    r := public.solicitar_acesso_empresa(p_codigo_convite);
    IF (r->>'sucesso')::boolean IS NOT TRUE THEN RETURN r; END IF;
    empresa := (r->>'empresa_id')::uuid;
    SELECT m.status = 'aprovado' INTO aprovado FROM public.empresa_membros m
    WHERE m.empresa_id = empresa AND m.user_id = uid AND m.papel = 'motorista';
    IF NOT FOUND THEN RETURN r; END IF; -- gestor da própria empresa não vira motorista
    -- Depois de aprovado, os dados conferidos pela gestão não mudam.
    IF aprovado AND EXISTS (SELECT 1 FROM public.motoristas_identificacao i WHERE i.empresa_id = empresa AND i.user_id = uid) THEN
      RETURN r;
    END IF;
    INSERT INTO public.motoristas_identificacao AS i (empresa_id, user_id, nome, cpf)
    VALUES (empresa, uid, nome_limpo, cpf_limpo)
    ON CONFLICT (empresa_id, user_id) DO UPDATE SET nome = EXCLUDED.nome, cpf = EXCLUDED.cpf, updated_at = now(),
      -- Pedido refeito depois de recusado pede uma CNH nova.
      cnh_storage_path = CASE WHEN recusado THEN NULL ELSE i.cnh_storage_path END,
      cnh_mime_type = CASE WHEN recusado THEN NULL ELSE i.cnh_mime_type END,
      cnh_tamanho_bytes = CASE WHEN recusado THEN NULL ELSE i.cnh_tamanho_bytes END,
      cnh_enviada_em = CASE WHEN recusado THEN NULL ELSE i.cnh_enviada_em END;
    UPDATE public.perfis_usuarios SET nome = nome_limpo, telefone = COALESCE(celular_limpo, telefone), updated_at = now() WHERE id = uid;
    RETURN r;
  EXCEPTION WHEN unique_violation THEN
    -- Desfaz o pedido inteiro. Conta como tentativa errada, para ninguém testar CPFs em série.
    PERFORM ec_private.registrar_falha_convite('u:' || uid::text);
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'CPF_EM_USO', 'mensagem', 'Este CPF já tem cadastro nesta empresa. Fale com a gestão.');
  END;
END $$;
REVOKE ALL ON FUNCTION public.solicitar_acesso_com_dados(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_acesso_com_dados(text, text, text, text) TO authenticated;
