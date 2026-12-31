-- Relatos de problemas enviados pelo painel, com imagens, e caixa de entrada exclusiva do suporte.
CREATE TABLE IF NOT EXISTS ec_private.suporte (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS ec_private.relatos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assunto text NOT NULL CHECK(assunto IN ('pagamento','rotas','motoristas','clientes','acesso','outro')),
  descricao text NOT NULL CHECK(length(descricao) BETWEEN 10 AND 2000),
  imagens text[] NOT NULL DEFAULT '{}' CHECK(cardinality(imagens)<=3),
  contexto jsonb NOT NULL DEFAULT '{}' CHECK(length(contexto::text)<=2000),
  status text NOT NULL DEFAULT 'novo' CHECK(status IN ('novo','em_analise','resolvido')),
  resposta text CHECK(length(resposta)<=1000),
  criado_em timestamptz NOT NULL DEFAULT now(), atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS relatos_status ON ec_private.relatos(status,criado_em DESC);
CREATE INDEX IF NOT EXISTS relatos_empresa ON ec_private.relatos(empresa_id,criado_em DESC);
CREATE INDEX IF NOT EXISTS relatos_autor ON ec_private.relatos(user_id,criado_em DESC);
ALTER TABLE ec_private.suporte ENABLE ROW LEVEL SECURITY;
ALTER TABLE ec_private.relatos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ec_private.suporte,ec_private.relatos FROM PUBLIC,anon,authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('relatos-imagens','relatos-imagens',false,5242880,ARRAY['image/jpeg'])
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

CREATE OR REPLACE FUNCTION ec_private.e_suporte()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM ec_private.suporte s WHERE s.user_id=auth.uid());
$$;
REVOKE ALL ON FUNCTION ec_private.e_suporte() FROM PUBLIC,anon,authenticated;

-- Caminho: empresa/pessoa/arquivo.jpg. Só o gestor envia, na própria pasta, até 30 imagens por dia.
CREATE OR REPLACE FUNCTION public.fn_pode_enviar_imagem_relato(p_nome text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE hex text:='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
BEGIN
  IF auth.uid() IS NULL OR p_nome IS NULL OR p_nome !~ ('^'||hex||'/'||hex||'/'||hex||'\.jpg$') OR split_part(p_nome,'/',2)<>auth.uid()::text THEN RETURN false; END IF;
  RETURN public.fn_usuario_e_gestor_empresa(split_part(p_nome,'/',1)::uuid,auth.uid()) IS TRUE
    AND (SELECT count(*) FROM storage.objects o WHERE o.bucket_id='relatos-imagens' AND split_part(o.name,'/',2)=auth.uid()::text AND o.created_at>now()-interval '1 day')<30;
END $$;
CREATE OR REPLACE FUNCTION public.fn_pode_ver_imagem_relato(p_nome text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT auth.uid() IS NOT NULL AND (split_part(p_nome,'/',2)=auth.uid()::text OR ec_private.e_suporte());
$$;
REVOKE ALL ON FUNCTION public.fn_pode_enviar_imagem_relato(text),public.fn_pode_ver_imagem_relato(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_pode_enviar_imagem_relato(text),public.fn_pode_ver_imagem_relato(text) TO authenticated;
DROP POLICY IF EXISTS "Gestor envia imagem de relato" ON storage.objects;
CREATE POLICY "Gestor envia imagem de relato" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='relatos-imagens' AND public.fn_pode_enviar_imagem_relato(name));
DROP POLICY IF EXISTS "Autor e suporte veem imagem de relato" ON storage.objects;
CREATE POLICY "Autor e suporte veem imagem de relato" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='relatos-imagens' AND public.fn_pode_ver_imagem_relato(name));

-- Funciona também com o plano vencido: problema para pagar é justamente o que mais precisa chegar.
CREATE OR REPLACE FUNCTION public.registrar_relato(p_empresa_id uuid,p_assunto text,p_descricao text,p_imagens text[] DEFAULT '{}',p_contexto jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE texto text:=btrim(coalesce(p_descricao,'')); imagens text[]:=coalesce(p_imagens,'{}'); contexto jsonb:=coalesce(p_contexto,'{}'); n bigint;
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
  IF p_assunto IS NULL OR p_assunto NOT IN ('pagamento','rotas','motoristas','clientes','acesso','outro') THEN RAISE EXCEPTION 'Selecione o assunto.' USING ERRCODE='22023'; END IF;
  IF length(texto) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'Descreva o problema em 10 a 2.000 caracteres.' USING ERRCODE='22023'; END IF;
  IF cardinality(imagens)>3 THEN RAISE EXCEPTION 'Envie até 3 imagens.' USING ERRCODE='22023'; END IF;
  IF jsonb_typeof(contexto)<>'object' OR length(contexto::text)>2000 THEN contexto:='{}'; END IF;
  IF EXISTS(SELECT 1 FROM unnest(imagens) i WHERE i IS NULL OR i NOT LIKE p_empresa_id::text||'/'||auth.uid()::text||'/%'
    OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='relatos-imagens' AND o.name=i)) THEN
    RAISE EXCEPTION 'Não foi possível confirmar as imagens. Anexe-as novamente.' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('relato:'||auth.uid()::text,0));
  IF (SELECT count(*) FROM ec_private.relatos r WHERE r.user_id=auth.uid() AND r.criado_em>now()-interval '1 day')>=10 THEN
    RAISE EXCEPTION 'Você atingiu o limite de relatos de hoje. Já estamos analisando os anteriores.' USING ERRCODE='22023'; END IF;
  INSERT INTO ec_private.relatos(empresa_id,user_id,assunto,descricao,imagens,contexto) VALUES(p_empresa_id,auth.uid(),p_assunto,texto,imagens,contexto) RETURNING numero INTO n;
  RETURN jsonb_build_object('sucesso',true,'numero',n);
END $$;
REVOKE ALL ON FUNCTION public.registrar_relato(uuid,text,text,text[],jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_relato(uuid,text,text,text[],jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.meus_relatos(p_empresa_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(p_empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Acesso de gestão obrigatório.' USING ERRCODE='42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(x ORDER BY x.criado_em DESC),'[]') FROM (SELECT r.id,r.numero,r.assunto,r.descricao,r.status,r.resposta,cardinality(r.imagens) AS imagens,r.criado_em
    FROM ec_private.relatos r WHERE r.empresa_id=p_empresa_id AND r.user_id=auth.uid() ORDER BY r.criado_em DESC LIMIT 20) x);
END $$;
REVOKE ALL ON FUNCTION public.meus_relatos(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meus_relatos(uuid) TO authenticated;

-- Quantos relatos novos aguardam o suporte. NULL para quem não é do suporte: o menu nem mostra a caixa de entrada.
CREATE OR REPLACE FUNCTION public.relatos_novos()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT CASE WHEN ec_private.e_suporte() THEN (SELECT count(*)::integer FROM ec_private.relatos WHERE status='novo') END;
$$;
REVOKE ALL ON FUNCTION public.relatos_novos() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.relatos_novos() TO authenticated;

CREATE OR REPLACE FUNCTION public.listar_relatos_suporte(p_resolvidos boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF ec_private.e_suporte() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso exclusivo do suporte.' USING ERRCODE='42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(x ORDER BY x.criado_em DESC),'[]') FROM (
    SELECT r.id,r.numero,r.assunto,r.descricao,r.imagens,r.contexto,r.status,r.resposta,r.criado_em,e.nome AS empresa,p.nome AS autor,u.email,c.celular
    FROM ec_private.relatos r JOIN public.empresas e ON e.id=r.empresa_id LEFT JOIN auth.users u ON u.id=r.user_id LEFT JOIN public.perfis_usuarios p ON p.id=r.user_id
      LEFT JOIN ec_private.cadastros_empresas c ON c.empresa_id=r.empresa_id
    WHERE (r.status='resolvido')=coalesce(p_resolvidos,false) ORDER BY r.criado_em DESC LIMIT 100) x);
END $$;
REVOKE ALL ON FUNCTION public.listar_relatos_suporte(boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.listar_relatos_suporte(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.atualizar_relato(p_id uuid,p_status text,p_resposta text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF ec_private.e_suporte() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso exclusivo do suporte.' USING ERRCODE='42501'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('novo','em_analise','resolvido') OR length(btrim(p_resposta))>1000 THEN RAISE EXCEPTION 'Confira a situação e a resposta (até 1.000 caracteres).' USING ERRCODE='22023'; END IF;
  UPDATE ec_private.relatos SET status=p_status,resposta=CASE WHEN p_resposta IS NULL THEN resposta ELSE nullif(btrim(p_resposta),'') END,atualizado_em=now() WHERE id=p_id;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.atualizar_relato(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_relato(uuid,text,text) TO authenticated;
