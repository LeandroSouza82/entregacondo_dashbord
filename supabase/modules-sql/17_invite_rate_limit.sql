-- Limite de tentativas nos códigos de convite.
-- Códigos antigos e curtos continuam válidos, mas ninguém consegue testar milhares
-- de combinações: 10 erros por pessoa (ou IP) em 15 minutos bloqueiam por 15 minutos,
-- e 300 erros no total em 15 minutos pausam todas as consultas por convite.

CREATE TABLE IF NOT EXISTS ec_private.convite_falhas (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chave text NOT NULL CHECK (char_length(chave) BETWEEN 1 AND 100),
    ocorrido_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_convite_falhas_chave_tempo ON ec_private.convite_falhas (chave, ocorrido_em);
CREATE INDEX IF NOT EXISTS idx_convite_falhas_tempo ON ec_private.convite_falhas (ocorrido_em);
ALTER TABLE ec_private.convite_falhas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ec_private.convite_falhas FROM PUBLIC, anon, authenticated;

-- Chave do visitante anônimo: hash do IP informado pelo gateway (nunca o IP em texto).
CREATE OR REPLACE FUNCTION ec_private.chave_visitante_convite() RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE ip text;
BEGIN
  BEGIN
    ip := btrim(split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1));
  EXCEPTION WHEN others THEN ip := NULL;
  END;
  -- Sem IP (chamada interna/testes): só o limite global vale.
  RETURN CASE WHEN NULLIF(ip, '') IS NULL THEN NULL ELSE 'ip:' || md5(ip) END;
END $$;

CREATE OR REPLACE FUNCTION ec_private.convite_tentativa_permitida(p_chave text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT count(*) FROM ec_private.convite_falhas f
           WHERE f.chave = p_chave AND f.ocorrido_em > now() - interval '15 minutes') < 10
     AND (SELECT count(*) FROM ec_private.convite_falhas f
           WHERE f.ocorrido_em > now() - interval '15 minutes') < 300;
$$;

CREATE OR REPLACE FUNCTION ec_private.registrar_falha_convite(p_chave text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO ec_private.convite_falhas (chave) VALUES (left(COALESCE(p_chave, 'sem-ip'), 100));
  DELETE FROM ec_private.convite_falhas WHERE ocorrido_em < now() - interval '1 day';
END $$;

REVOKE ALL ON FUNCTION ec_private.chave_visitante_convite() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ec_private.convite_tentativa_permitida(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ec_private.registrar_falha_convite(text) FROM PUBLIC, anon, authenticated;

-- VOLATILE: precisa gravar a falha (STABLE rodaria em transação somente leitura no PostgREST).
CREATE OR REPLACE FUNCTION public.consultar_convite_motorista(p_codigo_convite text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE company_name text; matches bigint; visitor text := ec_private.chave_visitante_convite();
BEGIN
 IF p_codigo_convite IS NULL OR length(btrim(p_codigo_convite)) NOT BETWEEN 1 AND 50
  OR p_codigo_convite ~ '[[:cntrl:]]' THEN RETURN '{"sucesso":false}'::jsonb; END IF;
 IF NOT ec_private.convite_tentativa_permitida(visitor) THEN RETURN '{"sucesso":false}'::jsonb; END IF;
 SELECT count(*),min(c.nome) INTO matches,company_name FROM public.empresas c
 WHERE upper(btrim(c.codigo_convite))=upper(btrim(p_codigo_convite)) AND c.ativa;
 IF matches<>1 THEN
  PERFORM ec_private.registrar_falha_convite(visitor);
  RETURN '{"sucesso":false}'::jsonb;
 END IF;
 RETURN jsonb_build_object('sucesso',true,'empresa_nome',company_name);
END $$;
REVOKE ALL ON FUNCTION public.consultar_convite_motorista(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consultar_convite_motorista(text) TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.solicitar_acesso_empresa(
    p_codigo_convite TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_empresa RECORD;
    v_membro_existente RECORD;
    v_solicitacao_existente RECORD;
    v_novo_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object(
            'sucesso', FALSE,
            'codigo', 'NAO_AUTENTICADO',
            'mensagem', 'Usuário não autenticado.'
        );
    END IF;

    IF NOT ec_private.convite_tentativa_permitida('u:' || v_user_id::text) THEN
        RETURN jsonb_build_object(
            'sucesso', FALSE,
            'codigo', 'MUITAS_TENTATIVAS',
            'mensagem', 'Muitas tentativas com código inválido. Aguarde 15 minutos e tente de novo.'
        );
    END IF;

    -- 1. Localiza a empresa pelo código de convite ativo
    SELECT * INTO v_empresa
    FROM public.empresas
    WHERE UPPER(TRIM(codigo_convite)) = UPPER(TRIM(p_codigo_convite))
      AND ativa = TRUE;

    IF NOT FOUND THEN
        PERFORM ec_private.registrar_falha_convite('u:' || v_user_id::text);
        RETURN jsonb_build_object(
            'sucesso', FALSE,
            'codigo', 'EMPRESA_NAO_ENCONTRADA',
            'mensagem', 'Código de convite inválido ou empresa inativa.'
        );
    END IF;

    -- 2. Verifica se o usuário já possui vínculo com esta empresa
    SELECT * INTO v_membro_existente
    FROM public.empresa_membros
    WHERE empresa_id = v_empresa.id AND user_id = v_user_id;

    IF FOUND THEN
        IF v_membro_existente.status = 'aprovado' THEN
            RETURN jsonb_build_object(
                'sucesso', TRUE,
                'codigo', 'JA_APROVADO',
                'mensagem', 'Você já é um membro aprovado desta empresa.',
                'empresa_id', v_empresa.id,
                'empresa_nome', v_empresa.nome
            );
        ELSIF v_membro_existente.status = 'suspenso' THEN
            RETURN jsonb_build_object(
                'sucesso', FALSE,
                'codigo', 'USUARIO_SUSPENSO',
                'mensagem', 'Seu acesso a esta empresa está suspenso. Contate a gestão.'
            );
        END IF;
    END IF;

    -- 3. Verifica se já existe solicitação pendente (idempotência)
    SELECT * INTO v_solicitacao_existente
    FROM public.solicitacoes_acesso
    WHERE empresa_id = v_empresa.id AND user_id = v_user_id;

    IF FOUND AND v_solicitacao_existente.status = 'pendente' THEN
        RETURN jsonb_build_object(
            'sucesso', TRUE,
            'codigo', 'SOLICITACAO_EXISTENTE',
            'mensagem', 'Sua solicitação anterior já está pendente de análise pela gestão.',
            'empresa_id', v_empresa.id,
            'empresa_nome', v_empresa.nome,
            'solicitacao_id', v_solicitacao_existente.id
        );
    END IF;

    -- 4. Registra solicitação estritamente com papel_solicitado = 'motorista'
    INSERT INTO public.solicitacoes_acesso (
        empresa_id,
        user_id,
        papel_solicitado,
        status,
        motivo_decisao,
        created_at,
        updated_at
    ) VALUES (
        v_empresa.id,
        v_user_id,
        'motorista',
        'pendente',
        NULL,
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
    )
    ON CONFLICT (empresa_id, user_id) DO UPDATE SET
        papel_solicitado = 'motorista',
        status = 'pendente',
        motivo_decisao = NULL,
        decidido_por = NULL,
        decidido_em = NULL,
        updated_at = timezone('utc'::text, now())
    RETURNING id INTO v_novo_id;

    -- Cria ou atualiza membro em estado pendente
    INSERT INTO public.empresa_membros (
        empresa_id,
        user_id,
        papel,
        status,
        updated_at
    ) VALUES (
        v_empresa.id,
        v_user_id,
        'motorista',
        'pendente',
        timezone('utc'::text, now())
    )
    ON CONFLICT (empresa_id, user_id) DO UPDATE SET
        status = CASE 
            WHEN empresa_membros.status = 'aprovado' THEN 'aprovado'
            ELSE 'pendente' 
        END,
        updated_at = timezone('utc'::text, now());

    RETURN jsonb_build_object(
        'sucesso', TRUE,
        'codigo', 'SOLICITACAO_REGISTRADA',
        'mensagem', 'Solicitação de acesso enviada com sucesso.',
        'empresa_id', v_empresa.id,
        'empresa_nome', v_empresa.nome,
        'solicitacao_id', v_novo_id
    );
END;
$$;
