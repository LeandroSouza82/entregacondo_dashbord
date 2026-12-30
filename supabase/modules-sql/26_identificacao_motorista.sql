-- Nome completo, CPF e CNH do motorista, enviados junto com o pedido de entrada.
-- Tabela própria: quem já está aprovado, sem esses dados, continua trabalhando normalmente.
CREATE TABLE IF NOT EXISTS public.motoristas_identificacao (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (length(nome) BETWEEN 5 AND 100),
  cpf text NOT NULL CHECK (cpf ~ '^[0-9]{11}$'),
  cnh_storage_path text UNIQUE,
  cnh_mime_type text CHECK (cnh_mime_type IN ('image/jpeg', 'image/png', 'application/pdf')),
  cnh_tamanho_bytes integer CHECK (cnh_tamanho_bytes > 0),
  cnh_enviada_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, user_id),
  CONSTRAINT motoristas_identificacao_cpf_unico UNIQUE (empresa_id, cpf),
  CHECK (cnh_storage_path IS NULL OR (cnh_mime_type IS NOT NULL AND cnh_tamanho_bytes IS NOT NULL AND cnh_enviada_em IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS motoristas_identificacao_user_idx ON public.motoristas_identificacao(user_id);
ALTER TABLE public.motoristas_identificacao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.motoristas_identificacao FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.motoristas_identificacao TO authenticated;
DROP POLICY IF EXISTS "Motorista e gestao leem a identificacao" ON public.motoristas_identificacao;
CREATE POLICY "Motorista e gestao leem a identificacao" ON public.motoristas_identificacao FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.fn_usuario_e_gestor_empresa(empresa_id, (SELECT auth.uid())));

-- CNH trocada ou apagada: o arquivo antigo vai para a fila de limpeza que já existe.
CREATE OR REPLACE FUNCTION ec_private.liberar_cnh_antiga() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.cnh_storage_path IS NOT NULL AND (TG_OP = 'DELETE' OR NEW.cnh_storage_path IS DISTINCT FROM OLD.cnh_storage_path) THEN
    UPDATE public.storage_limpeza_fila
    SET status = 'pendente', motivo = 'substituicao_cnh', tentativas = 0, ultimo_erro = NULL,
        autorizado_em = now(), updated_at = now()
    WHERE storage_path = OLD.cnh_storage_path AND status = 'vinculado';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ec_private.liberar_cnh_antiga() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS liberar_cnh_antiga ON public.motoristas_identificacao;
CREATE TRIGGER liberar_cnh_antiga AFTER DELETE OR UPDATE OF cnh_storage_path ON public.motoristas_identificacao
  FOR EACH ROW EXECUTE FUNCTION ec_private.liberar_cnh_antiga();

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

-- Lugar único e reservado para o arquivo da CNH, no mesmo depósito fechado dos documentos.
CREATE OR REPLACE FUNCTION public.reservar_upload_cnh(p_empresa_id uuid, p_extensao text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid(); permissao jsonb := public.fn_validar_autorizacao_condutor(p_empresa_id, auth.uid()); caminho text;
BEGIN
  IF uid IS NULL OR (permissao->>'autorizado')::boolean IS NOT TRUE THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', permissao->>'codigo', 'mensagem', permissao->>'mensagem');
  END IF;
  IF p_extensao IS NULL OR p_extensao NOT IN ('jpg', 'png', 'pdf') THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'EXTENSAO_INVALIDA', 'mensagem', 'Envie a CNH em JPG, PNG ou PDF.');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.motoristas_identificacao i WHERE i.empresa_id = p_empresa_id AND i.user_id = uid) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'SEM_IDENTIFICACAO', 'mensagem', 'Preencha o nome e o CPF antes de enviar a CNH.');
  END IF;
  caminho := p_empresa_id || '/' || uid || '/cnh_' || gen_random_uuid() || '.' || p_extensao;
  INSERT INTO public.storage_limpeza_fila (bucket_id, storage_path, empresa_id, user_id, motivo, status)
  VALUES ('veiculos-documentos', caminho, p_empresa_id, uid, 'reserva_upload_cnh', 'reservado');
  RETURN jsonb_build_object('sucesso', true, 'storage_path', caminho);
END $$;
REVOKE ALL ON FUNCTION public.reservar_upload_cnh(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_upload_cnh(uuid, text) TO authenticated;

-- Liga a CNH enviada ao cadastro, conferindo o arquivo que chegou de verdade.
CREATE OR REPLACE FUNCTION public.anexar_minha_cnh(p_empresa_id uuid, p_storage_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid(); permissao jsonb := public.fn_validar_autorizacao_condutor(p_empresa_id, auth.uid());
  dados public.motoristas_identificacao%ROWTYPE; arquivo jsonb; tipo text; tamanho bigint;
BEGIN
  IF uid IS NULL OR (permissao->>'autorizado')::boolean IS NOT TRUE THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', permissao->>'codigo', 'mensagem', permissao->>'mensagem');
  END IF;
  SELECT * INTO dados FROM public.motoristas_identificacao i WHERE i.empresa_id = p_empresa_id AND i.user_id = uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'SEM_IDENTIFICACAO', 'mensagem', 'Preencha o nome e o CPF antes de enviar a CNH.');
  END IF;
  IF dados.cnh_storage_path = p_storage_path THEN RETURN jsonb_build_object('sucesso', true, 'codigo', 'CNH_JA_ANEXADA'); END IF;
  IF dados.cnh_storage_path IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.empresa_membros m WHERE m.empresa_id = p_empresa_id AND m.user_id = uid AND m.status = 'aprovado') THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'CNH_CONFERIDA', 'mensagem', 'A sua CNH já foi conferida pela gestão.');
  END IF;
  PERFORM 1 FROM public.storage_limpeza_fila f
  WHERE f.storage_path = p_storage_path AND f.user_id = uid AND f.empresa_id = p_empresa_id
    AND f.motivo = 'reserva_upload_cnh' AND f.status = 'reservado' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ARQUIVO_NAO_RESERVADO', 'mensagem', 'Envie a foto da CNH de novo.');
  END IF;
  SELECT o.metadata INTO arquivo FROM storage.objects o WHERE o.bucket_id = 'veiculos-documentos' AND o.name = p_storage_path;
  tipo := lower(arquivo->>'mimetype'); tamanho := (arquivo->>'size')::bigint;
  IF tipo IS NULL OR tipo NOT IN ('image/jpeg', 'image/png', 'application/pdf') OR tamanho IS NULL OR tamanho NOT BETWEEN 1 AND 10485760 THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ARQUIVO_INVALIDO', 'mensagem', 'A foto da CNH não chegou inteira. Envie de novo.');
  END IF;
  UPDATE public.motoristas_identificacao SET cnh_storage_path = p_storage_path, cnh_mime_type = tipo,
    cnh_tamanho_bytes = tamanho, cnh_enviada_em = now(), updated_at = now()
  WHERE empresa_id = p_empresa_id AND user_id = uid;
  UPDATE public.storage_limpeza_fila SET status = 'vinculado', updated_at = now() WHERE storage_path = p_storage_path;
  RETURN jsonb_build_object('sucesso', true, 'codigo', 'CNH_ANEXADA');
END $$;
REVOKE ALL ON FUNCTION public.anexar_minha_cnh(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anexar_minha_cnh(uuid, text) TO authenticated;
