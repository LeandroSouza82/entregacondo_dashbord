-- A cota bloqueia exatamente no limite e só o servidor pode reservar.
BEGIN;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.reservar_cota_rotas('matriz'); RAISE EXCEPTION 'usuário reservou cota';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.role','service_role',true);
SELECT set_config('request.jwt.claim.sub','',true);
DO $$ DECLARE ok int := 0; BEGIN
 INSERT INTO ec_private.cota_rotas(dia,servico,usadas) VALUES ((now() AT TIME ZONE 'UTC')::date,'matriz',398);
 FOR i IN 1..5 LOOP IF public.reservar_cota_rotas('matriz') THEN ok := ok + 1; END IF; END LOOP;
 IF ok <> 2 THEN RAISE EXCEPTION 'esperava 2 reservas até o limite, veio %', ok; END IF;
 IF (SELECT usadas FROM ec_private.cota_rotas WHERE servico='matriz' AND dia=(now() AT TIME ZONE 'UTC')::date) <> 400 THEN RAISE EXCEPTION 'passou do limite'; END IF;
 IF NOT public.reservar_cota_rotas('trajeto') THEN RAISE EXCEPTION 'trajeto deveria estar livre'; END IF;
 IF public.reservar_cota_rotas('outro') THEN RAISE EXCEPTION 'serviço desconhecido aceito'; END IF;
END $$;
ROLLBACK;
