BEGIN;
CREATE TEMP TABLE invitation_counts AS SELECT
 (SELECT count(*) FROM public.empresas) companies,
 (SELECT count(*) FROM public.empresa_membros) members,
 (SELECT count(*) FROM public.solicitacoes_acesso) requests,
 (SELECT count(*) FROM public.motoristas) drivers;
SELECT set_config('test.invite_code',(SELECT codigo_convite FROM public.empresas WHERE id='11111111-1111-1111-1111-111111111111'),true);
SELECT set_config('test.invite_name',(SELECT nome FROM public.empresas WHERE id='11111111-1111-1111-1111-111111111111'),true);
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE anon;
DO $$ DECLARE result jsonb;
BEGIN
 result:=public.consultar_convite_motorista('  '||lower(current_setting('test.invite_code'))||' ');
 IF result->>'empresa_nome' IS DISTINCT FROM current_setting('test.invite_name') OR result->>'sucesso'<>'true' THEN RAISE EXCEPTION 'Invitation company lookup failed'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(result))<>2 THEN RAISE EXCEPTION 'Invitation exposes more than company identity'; END IF;
 IF public.consultar_convite_motorista('INVALID-CODE')<>'{"sucesso":false}'::jsonb OR public.consultar_convite_motorista(NULL)<>'{"sucesso":false}'::jsonb OR public.consultar_convite_motorista(repeat('A',51))<>'{"sucesso":false}'::jsonb THEN RAISE EXCEPTION 'Invalid invitation accepted'; END IF;
 BEGIN
  PERFORM public.solicitar_acesso_empresa(current_setting('test.invite_code'));
  RAISE EXCEPTION 'Anonymous invitation bypassed registration';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE public.empresas SET ativa=false WHERE id='11111111-1111-1111-1111-111111111111';
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF public.consultar_convite_motorista(current_setting('test.invite_code'))<>'{"sucesso":false}'::jsonb THEN RAISE EXCEPTION 'Inactive company invitation accepted'; END IF;
END $$;
RESET ROLE;
DO $$ DECLARE before invitation_counts%ROWTYPE;
BEGIN
 SELECT * INTO before FROM invitation_counts;
 IF before.companies<>(SELECT count(*) FROM public.empresas) OR before.members<>(SELECT count(*) FROM public.empresa_membros) OR before.requests<>(SELECT count(*) FROM public.solicitacoes_acesso) OR before.drivers<>(SELECT count(*) FROM public.motoristas) THEN RAISE EXCEPTION 'Invitation lookup changes registration or approval state'; END IF;
END $$;
ROLLBACK;
