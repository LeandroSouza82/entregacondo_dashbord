-- 10 códigos errados bloqueiam a pessoa por 15 minutos; outra pessoa segue livre.
BEGIN;
SELECT set_config('test.invite_code',(SELECT codigo_convite FROM public.empresas WHERE id='22222222-2222-2222-2222-222222222222'),true);
SELECT set_config('request.jwt.claim.sub','99999999-9999-9999-9999-999999999999',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 FOR i IN 1..10 LOOP
  r := public.solicitar_acesso_empresa('CODIGO-ERRADO-'||i);
  IF r->>'codigo' <> 'EMPRESA_NAO_ENCONTRADA' THEN RAISE EXCEPTION 'tentativa % deveria só falhar: %', i, r; END IF;
 END LOOP;
 r := public.solicitar_acesso_empresa(current_setting('test.invite_code'));
 IF r->>'codigo' <> 'MUITAS_TENTATIVAS' THEN RAISE EXCEPTION 'limite de tentativas não bloqueou: %', r; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','ffffffff-ffff-ffff-ffff-ffffffffffff',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r := public.solicitar_acesso_empresa('CODIGO-ERRADO');
 IF r->>'codigo' <> 'EMPRESA_NAO_ENCONTRADA' THEN RAISE EXCEPTION 'outro usuário foi bloqueado: %', r; END IF;
END $$;
RESET ROLE;
-- Visitante anônimo por IP.
SELECT set_config('request.headers','{"x-forwarded-for":"203.0.113.7, 10.0.0.1"}',true);
SET LOCAL ROLE anon;
DO $$ BEGIN
 FOR i IN 1..10 LOOP PERFORM public.consultar_convite_motorista('ERRADO-'||i); END LOOP;
 IF public.consultar_convite_motorista(current_setting('test.invite_code'))->>'sucesso' <> 'false' THEN RAISE EXCEPTION 'IP não foi bloqueado'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.headers','{"x-forwarded-for":"198.51.100.9"}',true);
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF public.consultar_convite_motorista(current_setting('test.invite_code'))->>'sucesso' <> 'true' THEN RAISE EXCEPTION 'outro IP foi bloqueado'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM ec_private.convite_falhas WHERE chave LIKE '%203.0.113%') THEN RAISE EXCEPTION 'IP gravado em texto'; END IF; END $$;
ROLLBACK;
