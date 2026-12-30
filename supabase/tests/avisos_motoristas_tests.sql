-- A gestão vê só quem está com os avisos ligados na própria empresa; motorista e visitante não consultam.
BEGIN;
DO $$ DECLARE alvo record; BEGIN
 SELECT m.id, m.user_id, m.empresa_id INTO alvo FROM public.motoristas m WHERE m.empresa_id='11111111-1111-1111-1111-111111111111' AND m.ativo AND m.user_id IS NOT NULL LIMIT 1;
 IF alvo.id IS NULL THEN RAISE EXCEPTION 'cenário sem motorista'; END IF;
 PERFORM set_config('teste.motorista', alvo.id::text, true);
 DELETE FROM public.push_envios; DELETE FROM public.push_dispositivos;
 INSERT INTO public.push_dispositivos(id,user_id,empresa_id,token) VALUES('99999999-0000-0000-0000-000000000001',alvo.user_id,alvo.empresa_id,'token-de-teste-com-mais-de-vinte');
END $$;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a uuid := '11111111-1111-1111-1111-111111111111'; BEGIN
 IF (SELECT avisos_ligados FROM public.avisos_dos_motoristas(a) WHERE motorista_id=current_setting('teste.motorista')::uuid) IS NOT TRUE THEN RAISE EXCEPTION 'aviso ligado não apareceu'; END IF;
 IF (SELECT count(*) FROM public.avisos_dos_motoristas(a)) <> (SELECT count(*) FROM public.motoristas WHERE empresa_id=a AND ativo) THEN RAISE EXCEPTION 'lista de motoristas diferente'; END IF;
 BEGIN PERFORM * FROM public.avisos_dos_motoristas('22222222-2222-2222-2222-222222222222'); RAISE EXCEPTION 'leu outra empresa'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE public.push_dispositivos SET ativo=false;
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.avisos_dos_motoristas('11111111-1111-1111-1111-111111111111') WHERE avisos_ligados) THEN RAISE EXCEPTION 'aviso desligado apareceu ligado'; END IF; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM * FROM public.avisos_dos_motoristas('11111111-1111-1111-1111-111111111111'); RAISE EXCEPTION 'motorista consultou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
DO $$ BEGIN IF has_function_privilege('anon','public.avisos_dos_motoristas(uuid)','EXECUTE') THEN RAISE EXCEPTION 'visitante executa'; END IF; END $$;
ROLLBACK;
