BEGIN;
CREATE FUNCTION pg_temp.ok(c boolean,l text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS DISTINCT FROM true THEN RAISE EXCEPTION 'proteção: %',l; END IF; END $$;
CREATE FUNCTION pg_temp.como(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub',CASE WHEN n=0 THEN '' ELSE 'ae000000-0000-0000-0000-00000000000'||n END,true) $$;
CREATE FUNCTION pg_temp.cadastrar(n int,tipo text,doc text,cel text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN
 PERFORM pg_temp.como(n);
 RETURN public.registrar_teste_empresa(jsonb_build_object('tipo_pessoa',tipo,'documento',doc,'nome_responsavel','Pessoa Teste','razao_social','Empresa Ltda','nome_fantasia','Empresa '||n,'celular',cel))->>'empresa_id';
EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN RETURN 'ERRO: '||SQLERRM; END $$;
INSERT INTO auth.users(id,email,email_confirmed_at) SELECT ('ae000000-0000-0000-0000-00000000000'||n)::uuid,'protecao'||n||'@example.test',now() FROM generate_series(1,8) n;
-- Celular: um teste só, inclusive após excluir a empresa; a recusa não consome o documento.
SELECT set_config('p.a',pg_temp.cadastrar(1,'pf','52998224725','(48) 98888-0001'),true);
SELECT pg_temp.ok(current_setting('p.a') NOT LIKE 'ERRO%','primeiro teste liberado');
SELECT pg_temp.ok(pg_temp.cadastrar(2,'pf','11144477735','48988880001') LIKE 'ERRO: Este celular já foi%','celular repetido recusado');
SELECT pg_temp.ok(NOT EXISTS(SELECT 1 FROM ec_private.documentos_teste WHERE documento='11144477735'),'recusa desfaz tudo');
SELECT pg_temp.ok(NOT EXISTS(SELECT 1 FROM public.empresa_membros WHERE user_id='ae000000-0000-0000-0000-000000000002'),'sem empresa pela metade');
SELECT set_config('p.b',pg_temp.cadastrar(2,'pf','11144477735','48988880002'),true);
SELECT pg_temp.ok(current_setting('p.b') NOT LIKE 'ERRO%','outro celular e CPF liberados');
-- CNPJ: inativo e não localizado recusados; ativo liberado sem alerta; não conferido liberado com alerta; filial avisa.
SELECT public.gravar_consulta_cnpj('11222333000181','inativa','X');
SELECT pg_temp.ok(pg_temp.cadastrar(3,'pj','11222333000181','48988880003') LIKE 'ERRO: Este CNPJ não está ativo%','inativo');
SELECT public.gravar_consulta_cnpj('11222333000181','nao_encontrada',null);
SELECT pg_temp.ok(pg_temp.cadastrar(3,'pj','11222333000181','48988880003') LIKE 'ERRO: Não localizamos%','não localizado');
SELECT public.gravar_consulta_cnpj('11222333000181','ativa','X LTDA');
SELECT set_config('p.c',pg_temp.cadastrar(3,'pj','11222333000181','48988880003'),true);
SELECT pg_temp.ok(current_setting('p.c') NOT LIKE 'ERRO%' AND NOT EXISTS(SELECT 1 FROM ec_private.alertas_teste WHERE empresa_id=current_setting('p.c')::uuid),'ativo sem alerta');
SELECT set_config('p.d',pg_temp.cadastrar(4,'pj','00000000E08G12','48988880004'),true);
SELECT pg_temp.ok((SELECT array_agg(motivo)=ARRAY['cnpj_nao_conferido'] FROM ec_private.alertas_teste WHERE empresa_id=current_setting('p.d')::uuid),'não conferido alerta');
SELECT set_config('p.filial',(SELECT '112223330002'||lpad(g::text,2,'0') FROM generate_series(0,99) g WHERE ec_private.documento_valido('pj','112223330002'||lpad(g::text,2,'0'))),true);
SELECT public.gravar_consulta_cnpj(current_setting('p.filial'),'ativa','X LTDA');
SELECT set_config('p.e',pg_temp.cadastrar(5,'pj',current_setting('p.filial'),'48988880005'),true);
SELECT pg_temp.ok(EXISTS(SELECT 1 FROM ec_private.alertas_teste WHERE empresa_id=current_setting('p.e')::uuid AND empresa_anterior=current_setting('p.c')::uuid AND motivo='cnpj_raiz'),'filial alerta');
-- Repetição de motorista entre empresas sem assinatura, com a mais nova como suspeita.
SELECT pg_temp.como(0);
UPDATE ec_private.assinaturas_empresas SET teste_inicio=now()-interval '40 days',teste_fim=now()-interval '10 days' WHERE empresa_id=current_setting('p.a')::uuid;
INSERT INTO public.motoristas_identificacao(empresa_id,user_id,nome,cpf) VALUES(current_setting('p.a')::uuid,'ae000000-0000-0000-0000-000000000006','Motorista Um','52998224725');
SELECT pg_temp.ok(NOT EXISTS(SELECT 1 FROM ec_private.alertas_teste WHERE motivo='motorista_cpf'),'primeiro uso não alerta');
INSERT INTO public.motoristas_identificacao(empresa_id,user_id,nome,cpf) VALUES(current_setting('p.b')::uuid,'ae000000-0000-0000-0000-000000000007','Motorista Um','52998224725');
SELECT pg_temp.ok(EXISTS(SELECT 1 FROM ec_private.alertas_teste WHERE motivo='motorista_cpf' AND empresa_id=current_setting('p.b')::uuid AND empresa_anterior=current_setting('p.a')::uuid),'CPF repetido alerta');
INSERT INTO public.veiculos_motoristas(user_id,empresa_id,tipo_veiculo,marca,modelo,placa) VALUES('ae000000-0000-0000-0000-000000000006',current_setting('p.a')::uuid,'carro','Fiat','Uno','ABC-1D23');
INSERT INTO public.veiculos_motoristas(user_id,empresa_id,tipo_veiculo,marca,modelo,placa) VALUES('ae000000-0000-0000-0000-000000000007',current_setting('p.b')::uuid,'carro','Fiat','Uno','abc1d23');
SELECT pg_temp.ok((SELECT count(*)=1 FROM ec_private.alertas_teste WHERE motivo='placa' AND detalhe='ABC1D23' AND empresa_id=current_setting('p.b')::uuid),'placa repetida alerta');
-- Empresa assinante não gera alerta.
UPDATE ec_private.assinaturas_empresas SET pago_ate=now()+interval '20 days' WHERE empresa_id=current_setting('p.c')::uuid;
INSERT INTO public.motoristas_identificacao(empresa_id,user_id,nome,cpf) VALUES(current_setting('p.c')::uuid,'ae000000-0000-0000-0000-000000000008','Motorista Um','52998224725');
SELECT pg_temp.ok(NOT EXISTS(SELECT 1 FROM ec_private.alertas_teste WHERE motivo='motorista_cpf' AND current_setting('p.c')::uuid IN(empresa_id,empresa_anterior)),'assinante não alerta');
-- Permissões: só o suporte vê; ninguém grava a consulta do CNPJ pelo navegador.
SELECT pg_temp.ok(NOT has_function_privilege('authenticated','public.gravar_consulta_cnpj(text,text,text)','EXECUTE') AND NOT has_function_privilege('anon','public.reservar_consulta_cnpj(text)','EXECUTE'),'permissões');
SELECT pg_temp.ok(NOT has_table_privilege('authenticated','ec_private.alertas_teste','SELECT') AND NOT has_table_privilege('authenticated','ec_private.celulares_teste','SELECT'),'tabelas privadas');
SELECT pg_temp.como(1);
SELECT pg_temp.ok(public.alertas_teste_novos() IS NULL,'cliente não vê quantidade');
DO $$ BEGIN PERFORM public.listar_alertas_teste(); RAISE EXCEPTION 'cliente listou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN PERFORM public.verificar_alerta_teste(gen_random_uuid(),true); RAISE EXCEPTION 'cliente alterou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
INSERT INTO ec_private.suporte VALUES('ae000000-0000-0000-0000-000000000001');
SELECT pg_temp.ok(public.alertas_teste_novos()=4 AND jsonb_array_length(public.listar_alertas_teste())=4,'suporte vê os quatro');
SELECT pg_temp.ok(public.listar_alertas_teste()::text NOT LIKE '%52998224725%','CPF não aparece no alerta');
SELECT pg_temp.ok(public.verificar_alerta_teste((SELECT id FROM ec_private.alertas_teste WHERE motivo='placa'),true),'suporte verifica');
SELECT pg_temp.ok(public.alertas_teste_novos()=3 AND jsonb_array_length(public.listar_alertas_teste(true))=1,'verificado sai da lista');
-- Consultas: resultado conhecido não gasta; limite diário de 10.
SELECT pg_temp.ok(public.reservar_consulta_cnpj('11.222.333/0001-81')->>'situacao'='ativa','resultado conhecido');
SELECT pg_temp.ok((SELECT bool_and((public.reservar_consulta_cnpj('00000000E08G12')->>'consultar')::boolean) FROM generate_series(1,10)),'dez consultas');
SELECT pg_temp.ok(public.reservar_consulta_cnpj('00000000E08G12')->>'consultar'='false','limite diário');
SELECT pg_temp.ok(public.reservar_consulta_cnpj('123')->>'consultar'='false','documento inválido');
SELECT pg_temp.como(0);
DELETE FROM public.empresas WHERE id=current_setting('p.b')::uuid;
SELECT pg_temp.ok(EXISTS(SELECT 1 FROM ec_private.celulares_teste WHERE celular='48988880002' AND empresa_id IS NULL),'celular continua registrado após excluir');
ROLLBACK;
