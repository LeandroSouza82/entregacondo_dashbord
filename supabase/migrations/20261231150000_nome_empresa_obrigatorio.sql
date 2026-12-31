-- O nome da empresa passa a ser obrigatório no cadastro. Aplicar junto com a publicação do painel novo.
CREATE OR REPLACE FUNCTION public.registrar_teste_empresa(p_cadastro jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u auth.users%ROWTYPE; m public.empresa_membros%ROWTYPE; company uuid;
 kind text:=p_cadastro->>'tipo_pessoa';
 doc text:=upper(regexp_replace(coalesce(p_cadastro->>'documento',''),'[./[:space:]-]','','g'));
 person text:=btrim(coalesce(p_cadastro->>'nome_responsavel',''));
 legal_name text:=btrim(coalesce(p_cadastro->>'razao_social',''));
 trade_name text:=btrim(coalesce(p_cadastro->>'nome_fantasia',''));
 phone text:=regexp_replace(coalesce(p_cadastro->>'celular',''),'[()[:space:]-]','','g');
 company_name text; claimed integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta.' USING ERRCODE='42501'; END IF;
 SELECT * INTO u FROM auth.users WHERE id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR u.email_confirmed_at IS NULL OR coalesce(u.is_anonymous,false) THEN
  RAISE EXCEPTION 'Confirme seu e-mail para iniciar o teste grátis.' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.empresa_membros WHERE user_id=u.id ORDER BY created_at DESC,id LIMIT 1;
 IF FOUND THEN
  IF m.status<>'aprovado' OR m.papel NOT IN ('admin','gestor') THEN
   RAISE EXCEPTION 'Sua conta já possui um vínculo empresarial. Consulte a gestão.' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('sucesso',true,'empresa_id',m.empresa_id,'existente',true);
 END IF;
 IF EXISTS(SELECT 1 FROM public.solicitacoes_acesso WHERE user_id=u.id)
 OR EXISTS(SELECT 1 FROM ec_private.assinaturas_empresas WHERE titular_id=u.id)
 OR EXISTS(SELECT 1 FROM ec_private.documentos_teste WHERE titular_id=u.id) THEN
  RAISE EXCEPTION 'Esta conta já possui cadastro. Entre na conta original ou contate o suporte para recuperar o acesso.' USING ERRCODE='42501'; END IF;
 IF NOT ec_private.documento_valido(kind,doc) THEN
  RAISE EXCEPTION 'Informe um CPF ou CNPJ válido para o tipo de cadastro selecionado.' USING ERRCODE='22023'; END IF;
 IF length(person) NOT BETWEEN 3 AND 120 OR length(trade_name) NOT BETWEEN 2 AND 120
 OR (kind='pj' AND length(legal_name) NOT BETWEEN 2 AND 120)
 OR phone !~ '^[1-9][0-9]9[0-9]{8}$' THEN
  RAISE EXCEPTION 'Confira o nome, os dados da empresa e o celular com DDD.' USING ERRCODE='22023'; END IF;
 -- Unique index serializes simultaneous registrations, including different accounts.
 -- Avoid returning a constraint error containing the document value.
 INSERT INTO ec_private.documentos_teste(tipo_pessoa,documento,titular_id)
 VALUES(kind,doc,u.id) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS claimed=ROW_COUNT;
 IF claimed=0 THEN
  RAISE EXCEPTION 'Não foi possível liberar um novo teste com este documento. Entre na conta original ou contate o suporte para recuperar o acesso.' USING ERRCODE='42501'; END IF;
 -- O nome da empresa aparece para os clientes: nunca usa o nome da pessoa no lugar.
 company_name:=trade_name;
 INSERT INTO public.empresas(nome,codigo_convite,ativa)
 VALUES(company_name,'EC-'||upper(replace(gen_random_uuid()::text,'-','')),true) RETURNING id INTO company;
 INSERT INTO public.perfis_usuarios(id,email,nome) VALUES(u.id,u.email,person)
 ON CONFLICT(id) DO UPDATE SET nome=excluded.nome,email=excluded.email;
 INSERT INTO public.empresa_membros(empresa_id,user_id,papel,status,aprovado_em)
 VALUES(company,u.id,'admin','aprovado',now());
 INSERT INTO ec_private.assinaturas_empresas(empresa_id,titular_id) VALUES(company,u.id);
 UPDATE ec_private.documentos_teste SET empresa_id=company WHERE tipo_pessoa=kind AND documento=doc;
 INSERT INTO ec_private.cadastros_empresas(empresa_id,tipo_pessoa,documento,nome_responsavel,razao_social,nome_fantasia,celular,email)
 VALUES(company,kind,doc,person,CASE WHEN kind='pj' THEN legal_name ELSE NULL END,nullif(trade_name,''),phone,u.email);
 RETURN jsonb_build_object('sucesso',true,'empresa_id',company,'existente',false,'teste_fim',now()+interval '30 days');
END;
$$;
