-- Só a gestão da própria empresa troca a mensagem; vazio volta ao texto padrão.
BEGIN;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a uuid := '11111111-1111-1111-1111-111111111111'; BEGIN
 IF (public.configurar_mensagem_problema(a,'  Olá! Passamos aí hoje.  ')->>'sucesso')::boolean IS NOT TRUE OR (SELECT mensagem_problema FROM public.empresas WHERE id=a) <> 'Olá! Passamos aí hoje.' THEN RAISE EXCEPTION 'mensagem não gravada'; END IF;
 IF (public.configurar_mensagem_problema(a,'curta')->>'sucesso')::boolean OR (public.configurar_mensagem_problema(a,repeat('x',601))->>'sucesso')::boolean THEN RAISE EXCEPTION 'tamanho inválido aceito'; END IF;
 IF (SELECT mensagem_problema FROM public.empresas WHERE id=a) <> 'Olá! Passamos aí hoje.' THEN RAISE EXCEPTION 'recusa apagou a mensagem'; END IF;
 PERFORM public.configurar_mensagem_problema(a,'  ');
 IF (SELECT mensagem_problema FROM public.empresas WHERE id=a) IS NOT NULL THEN RAISE EXCEPTION 'não voltou ao padrão'; END IF;
 BEGIN PERFORM public.configurar_mensagem_problema('22222222-2222-2222-2222-222222222222','Mensagem de outra empresa'); RAISE EXCEPTION 'alterou outra empresa'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.configurar_mensagem_problema('11111111-1111-1111-1111-111111111111','Mensagem do motorista'); RAISE EXCEPTION 'motorista alterou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
ROLLBACK;
