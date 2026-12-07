-- Usuário logado não consegue usar os helpers de autorização para investigar outra pessoa.
BEGIN;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true); -- gestor da empresa 2
SET LOCAL ROLE authenticated;
DO $$ DECLARE v uuid; BEGIN
 IF public.fn_usuario_e_gestor_empresa('11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') THEN RAISE EXCEPTION 'gestor helper revelou outro usuário'; END IF;
 IF public.fn_usuario_pertence_empresa('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc') THEN RAISE EXCEPTION 'pertence helper revelou outro usuário'; END IF;
 IF public.fn_usuario_e_motorista_ativo('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc') THEN RAISE EXCEPTION 'motorista helper revelou outro usuário'; END IF;
 IF public.fn_motorista_id_do_usuario('cccccccc-cccc-cccc-cccc-cccccccccccc') IS NOT NULL THEN RAISE EXCEPTION 'motorista_id revelou outro usuário'; END IF;
 IF (public.fn_validar_autorizacao_condutor('11111111-1111-1111-1111-111111111111','cccccccc-cccc-cccc-cccc-cccccccccccc')->>'autorizado')::boolean THEN RAISE EXCEPTION 'autorizacao revelou outro usuário'; END IF;
 SELECT id INTO v FROM public.veiculos_motoristas WHERE user_id='cccccccc-cccc-cccc-cccc-cccccccccccc';
 IF v IS NOT NULL AND public.fn_validar_completude_veiculo(v)->>'codigo' IS DISTINCT FROM 'VEICULO_NAO_ENCONTRADO' THEN RAISE EXCEPTION 'completude revelou veículo de outra empresa'; END IF;
 -- A própria consulta continua funcionando.
 IF NOT public.fn_usuario_e_gestor_empresa('22222222-2222-2222-2222-222222222222','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') THEN RAISE EXCEPTION 'gestor perdeu acesso à própria empresa'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true); -- gestor da empresa 1
SET LOCAL ROLE authenticated;
DO $$ DECLARE v uuid; BEGIN
 SELECT id INTO v FROM public.veiculos_motoristas WHERE user_id='cccccccc-cccc-cccc-cccc-cccccccccccc';
 IF v IS NOT NULL AND public.fn_validar_completude_veiculo(v)->>'codigo'='VEICULO_NAO_ENCONTRADO' THEN RAISE EXCEPTION 'gestor perdeu acesso ao veículo da empresa'; END IF;
 IF public.fn_motorista_id_do_usuario() IS NOT NULL THEN RAISE EXCEPTION 'gestor sem motorista deveria ser nulo'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true); -- o próprio motorista
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF public.fn_motorista_id_do_usuario('cccccccc-cccc-cccc-cccc-cccccccccccc') IS DISTINCT FROM 'c1000000-0000-0000-0000-000000000001' THEN RAISE EXCEPTION 'motorista perdeu o próprio id'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
