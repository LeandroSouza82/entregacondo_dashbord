-- Proteção do teste grátis: um por celular, CNPJ conferido na consulta pública e alertas de repetição para o suporte.
-- Falha na consulta pública nunca impede um cliente honesto: o cadastro segue e o suporte recebe um alerta.
CREATE TABLE IF NOT EXISTS ec_private.celulares_teste (
  celular text PRIMARY KEY CHECK(celular ~ '^[1-9][0-9]9[0-9]{8}$'),
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  teste_inicio timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ec_private.cnpj_conferidos (
  documento text PRIMARY KEY,
  situacao text NOT NULL CHECK(situacao IN ('ativa','inativa','nao_encontrada')),
  razao_social text CHECK(length(razao_social)<=200),
  conferido_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ec_private.cnpj_consultas (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dia date NOT NULL, total integer NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id,dia)
);
CREATE TABLE IF NOT EXISTS ec_private.alertas_teste (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  empresa_anterior uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  motivo text NOT NULL CHECK(motivo IN ('motorista_cpf','placa','cnpj_raiz','cnpj_nao_conferido')),
  detalhe text CHECK(length(detalhe)<=200),
  verificado boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT(empresa_id,empresa_anterior,motivo,detalhe)
);
CREATE INDEX IF NOT EXISTS celulares_teste_empresa ON ec_private.celulares_teste(empresa_id);
CREATE INDEX IF NOT EXISTS alertas_teste_anterior ON ec_private.alertas_teste(empresa_anterior);
CREATE INDEX IF NOT EXISTS alertas_teste_situacao ON ec_private.alertas_teste(verificado,criado_em DESC);
CREATE INDEX IF NOT EXISTS motoristas_identificacao_cpf ON public.motoristas_identificacao(cpf);
CREATE INDEX IF NOT EXISTS veiculos_motoristas_placa_normalizada ON public.veiculos_motoristas(upper(regexp_replace(placa,'[^A-Za-z0-9]','','g')));
ALTER TABLE ec_private.celulares_teste ENABLE ROW LEVEL SECURITY;
ALTER TABLE ec_private.cnpj_conferidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE ec_private.cnpj_consultas ENABLE ROW LEVEL SECURITY;
ALTER TABLE ec_private.alertas_teste ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ec_private.celulares_teste,ec_private.cnpj_conferidos,ec_private.cnpj_consultas,ec_private.alertas_teste FROM PUBLIC,anon,authenticated;

-- Quem já fez o teste também conta.
INSERT INTO ec_private.celulares_teste(celular,empresa_id,teste_inicio)
SELECT celular,empresa_id,cadastrado_em FROM ec_private.cadastros_empresas ORDER BY cadastrado_em ON CONFLICT DO NOTHING;

-- Chamada dentro do cadastro: qualquer recusa desfaz o cadastro inteiro.
CREATE OR REPLACE FUNCTION ec_private.proteger_teste_gratis(p_empresa uuid,p_tipo text,p_documento text,p_celular text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE novos integer; conferida text;
BEGIN
  INSERT INTO ec_private.celulares_teste(celular,empresa_id) VALUES(p_celular,p_empresa) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS novos=ROW_COUNT;
  IF novos=0 THEN
    RAISE EXCEPTION 'Este celular já foi utilizado em um teste grátis. Entre na conta original ou contate o suporte.' USING ERRCODE='42501'; END IF;
  IF p_tipo<>'pj' THEN RETURN; END IF;
  SELECT c.situacao INTO conferida FROM ec_private.cnpj_conferidos c WHERE c.documento=p_documento AND c.conferido_em>now()-interval '1 day';
  IF conferida='inativa' THEN
    RAISE EXCEPTION 'Este CNPJ não está ativo na Receita Federal. Confira o número ou contate o suporte.' USING ERRCODE='22023';
  ELSIF conferida='nao_encontrada' THEN
    RAISE EXCEPTION 'Não localizamos este CNPJ. Se a empresa foi aberta recentemente, cadastre-se com o CPF do responsável ou contate o suporte.' USING ERRCODE='22023';
  ELSIF conferida IS NULL THEN
    INSERT INTO ec_private.alertas_teste(empresa_id,motivo) VALUES(p_empresa,'cnpj_nao_conferido') ON CONFLICT DO NOTHING;
  END IF;
  -- Filial da mesma empresa: pode ser legítimo, então apenas avisa.
  INSERT INTO ec_private.alertas_teste(empresa_id,empresa_anterior,motivo)
  SELECT p_empresa,d.empresa_id,'cnpj_raiz' FROM ec_private.documentos_teste d
  WHERE d.tipo_pessoa='pj' AND left(d.documento,8)=left(p_documento,8) AND d.documento<>p_documento ON CONFLICT DO NOTHING;
END $$;

-- Só interessa quando as duas empresas têm teste e nenhuma está com assinatura paga.
CREATE OR REPLACE FUNCTION ec_private.registrar_repeticao(p_a uuid,p_b uuid,p_motivo text,p_detalhe text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  INSERT INTO ec_private.alertas_teste(empresa_id,empresa_anterior,motivo,detalhe)
  SELECT n.empresa_id,v.empresa_id,p_motivo,left(p_detalhe,200)
  FROM ec_private.assinaturas_empresas n JOIN ec_private.assinaturas_empresas v ON v.teste_inicio<n.teste_inicio
  WHERE ((n.empresa_id=p_a AND v.empresa_id=p_b) OR (n.empresa_id=p_b AND v.empresa_id=p_a))
    AND coalesce(n.pago_ate,'-infinity')<=now() AND coalesce(v.pago_ate,'-infinity')<=now()
  ON CONFLICT DO NOTHING;
$$;

-- O alerta é secundário: se falhar, o cadastro do motorista continua normalmente.
CREATE OR REPLACE FUNCTION ec_private.alertar_motorista_repetido()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE valor text;
BEGIN
  BEGIN
    IF TG_TABLE_NAME='motoristas_identificacao' THEN
      PERFORM ec_private.registrar_repeticao(NEW.empresa_id,i.empresa_id,'motorista_cpf',NEW.nome)
      FROM public.motoristas_identificacao i WHERE i.cpf=NEW.cpf AND i.empresa_id<>NEW.empresa_id;
    ELSE
      valor:=upper(regexp_replace(coalesce(NEW.placa,''),'[^A-Za-z0-9]','','g'));
      IF length(valor)>=7 THEN
        PERFORM ec_private.registrar_repeticao(NEW.empresa_id,o.empresa_id,'placa',valor)
        FROM (SELECT DISTINCT v.empresa_id FROM public.veiculos_motoristas v
          WHERE upper(regexp_replace(v.placa,'[^A-Za-z0-9]','','g'))=valor AND v.empresa_id<>NEW.empresa_id) o;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'alerta de teste grátis não registrado: %',SQLSTATE;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ec_private.proteger_teste_gratis(uuid,text,text,text),ec_private.registrar_repeticao(uuid,uuid,text,text),ec_private.alertar_motorista_repetido() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS alertar_cpf_repetido ON public.motoristas_identificacao;
CREATE TRIGGER alertar_cpf_repetido AFTER INSERT OR UPDATE OF cpf ON public.motoristas_identificacao FOR EACH ROW EXECUTE FUNCTION ec_private.alertar_motorista_repetido();
DROP TRIGGER IF EXISTS alertar_placa_repetida ON public.veiculos_motoristas;
CREATE TRIGGER alertar_placa_repetida AFTER INSERT OR UPDATE OF placa ON public.veiculos_motoristas FOR EACH ROW EXECUTE FUNCTION ec_private.alertar_motorista_repetido();

-- Antes da consulta pública: devolve o resultado já conhecido ou reserva uma das 10 consultas diárias da pessoa.
CREATE OR REPLACE FUNCTION public.reservar_consulta_cnpj(p_documento text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE doc text:=upper(regexp_replace(coalesce(p_documento,''),'[./[:space:]-]','','g')); c ec_private.cnpj_conferidos%ROWTYPE; usadas integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta.' USING ERRCODE='42501'; END IF;
  IF NOT ec_private.documento_valido('pj',doc) THEN RETURN jsonb_build_object('consultar',false); END IF;
  SELECT * INTO c FROM ec_private.cnpj_conferidos WHERE documento=doc AND conferido_em>now()-interval '12 hours';
  IF FOUND THEN RETURN jsonb_build_object('consultar',false,'situacao',c.situacao,'razao_social',c.razao_social); END IF;
  INSERT INTO ec_private.cnpj_consultas AS q(user_id,dia,total) VALUES(auth.uid(),(now() AT TIME ZONE 'America/Sao_Paulo')::date,1)
  ON CONFLICT(user_id,dia) DO UPDATE SET total=q.total+1 RETURNING total INTO usadas;
  RETURN jsonb_build_object('consultar',usadas<=10,'documento',doc);
END $$;
CREATE OR REPLACE FUNCTION public.gravar_consulta_cnpj(p_documento text,p_situacao text,p_razao_social text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  INSERT INTO ec_private.cnpj_conferidos(documento,situacao,razao_social) VALUES(p_documento,p_situacao,left(p_razao_social,200))
  ON CONFLICT(documento) DO UPDATE SET situacao=excluded.situacao,razao_social=excluded.razao_social,conferido_em=now();
$$;
REVOKE ALL ON FUNCTION public.reservar_consulta_cnpj(text),public.gravar_consulta_cnpj(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_consulta_cnpj(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gravar_consulta_cnpj(text,text,text) TO service_role;

-- Caixa do suporte. NULL para quem não é do suporte.
CREATE OR REPLACE FUNCTION public.alertas_teste_novos()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT CASE WHEN ec_private.e_suporte() THEN (SELECT count(*)::integer FROM ec_private.alertas_teste WHERE NOT verificado) END;
$$;
CREATE OR REPLACE FUNCTION public.listar_alertas_teste(p_verificados boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF ec_private.e_suporte() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso exclusivo do suporte.' USING ERRCODE='42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(x ORDER BY x.criado_em DESC),'[]') FROM (
    SELECT a.id,a.motivo,a.detalhe,a.verificado,a.criado_em,e.nome AS empresa,c.email,c.celular,s.teste_fim,
      o.nome AS anterior,oc.email AS anterior_email,os.teste_fim AS anterior_teste_fim
    FROM ec_private.alertas_teste a JOIN public.empresas e ON e.id=a.empresa_id
      LEFT JOIN ec_private.cadastros_empresas c ON c.empresa_id=a.empresa_id LEFT JOIN ec_private.assinaturas_empresas s ON s.empresa_id=a.empresa_id
      LEFT JOIN public.empresas o ON o.id=a.empresa_anterior LEFT JOIN ec_private.cadastros_empresas oc ON oc.empresa_id=a.empresa_anterior
      LEFT JOIN ec_private.assinaturas_empresas os ON os.empresa_id=a.empresa_anterior
    WHERE a.verificado=coalesce(p_verificados,false) ORDER BY a.criado_em DESC LIMIT 100) x);
END $$;
CREATE OR REPLACE FUNCTION public.verificar_alerta_teste(p_id uuid,p_verificado boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF ec_private.e_suporte() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso exclusivo do suporte.' USING ERRCODE='42501'; END IF;
  UPDATE ec_private.alertas_teste SET verificado=coalesce(p_verificado,true) WHERE id=p_id;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.alertas_teste_novos(),public.listar_alertas_teste(boolean),public.verificar_alerta_teste(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.alertas_teste_novos(),public.listar_alertas_teste(boolean),public.verificar_alerta_teste(uuid,boolean) TO authenticated;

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
 PERFORM ec_private.proteger_teste_gratis(company,kind,doc,phone);
 RETURN jsonb_build_object('sucesso',true,'empresa_id',company,'existente',false,'teste_fim',now()+interval '30 days');
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_teste_empresa(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_teste_empresa(jsonb) TO authenticated;
