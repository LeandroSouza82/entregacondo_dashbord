-- Só a gestão da própria empresa grava a sede; coordenadas absurdas são recusadas.
BEGIN;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (public.configurar_ponto_partida_empresa('11111111-1111-1111-1111-111111111111','Rua Oriente, 14 - Passa Vinte, Palhoça - SC',-27.66,-48.67)->>'sucesso')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'gestor não gravou a sede'; END IF;
 IF (SELECT ponto_partida_endereco FROM public.empresas WHERE id='11111111-1111-1111-1111-111111111111') NOT LIKE 'Rua Oriente%' THEN RAISE EXCEPTION 'sede não visível para o gestor'; END IF;
 IF (public.configurar_ponto_partida_empresa('11111111-1111-1111-1111-111111111111','Lugar',10,10)->>'sucesso')::boolean THEN RAISE EXCEPTION 'coordenada inválida aceita'; END IF;
 BEGIN PERFORM public.configurar_ponto_partida_empresa('22222222-2222-2222-2222-222222222222','Rua X, 1',-27.6,-48.6); RAISE EXCEPTION 'gestor alterou outra empresa';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.configurar_ponto_partida_empresa('11111111-1111-1111-1111-111111111111','Rua X, 1',-27.6,-48.6); RAISE EXCEPTION 'motorista alterou a sede';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
