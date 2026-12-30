-- Nome, CPF e CNH entram com o pedido; outra empresa não lê; CPF repetido desfaz tudo; aprovado não muda.
BEGIN;
SELECT set_config('teste.codigo',(SELECT codigo_convite FROM public.empresas WHERE id='22222222-2222-2222-2222-222222222222'),true);
SELECT set_config('teste.pedidos',(SELECT count(*)::text FROM public.solicitacoes_acesso),true);
INSERT INTO auth.users(id,email,raw_user_meta_data,role,aud) VALUES
 ('12121212-0000-0000-0000-000000000001','novo1@example.test','{"name":"Apelido do Google"}','authenticated','authenticated'),
 ('12121212-0000-0000-0000-000000000002','novo2@example.test','{"name":"Outro"}','authenticated','authenticated');
INSERT INTO public.perfis_usuarios(id,email,nome) VALUES
 ('12121212-0000-0000-0000-000000000001','novo1@example.test','Apelido do Google'),
 ('12121212-0000-0000-0000-000000000002','novo2@example.test','Outro') ON CONFLICT (id) DO NOTHING;

SELECT set_config('request.jwt.claim.sub','12121212-0000-0000-0000-000000000001',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE r jsonb; c text := current_setting('teste.codigo'); b uuid := '22222222-2222-2222-2222-222222222222'; caminho text; BEGIN
 IF public.solicitar_acesso_com_dados(c,'Maria','52998224725')->>'codigo' <> 'NOME_INVALIDO' THEN RAISE EXCEPTION 'aceitou nome sem sobrenome'; END IF;
 IF public.solicitar_acesso_com_dados(c,'maria@email.com x','52998224725')->>'codigo' <> 'NOME_INVALIDO' THEN RAISE EXCEPTION 'aceitou e-mail como nome'; END IF;
 IF public.solicitar_acesso_com_dados(c,'Maria da Silva','52998224724')->>'codigo' <> 'CPF_INVALIDO' THEN RAISE EXCEPTION 'aceitou CPF errado'; END IF;
 IF public.solicitar_acesso_com_dados(c,'Maria da Silva','11111111111')->>'codigo' <> 'CPF_INVALIDO' THEN RAISE EXCEPTION 'aceitou CPF repetido'; END IF;
 IF public.solicitar_acesso_com_dados('NAO-EXISTE','Maria da Silva','52998224725')->>'codigo' <> 'EMPRESA_NAO_ENCONTRADA' THEN RAISE EXCEPTION 'aceitou código errado'; END IF;
 IF public.solicitar_acesso_com_dados(c,'Maria da Silva','52998224725','4833334444')->>'codigo' <> 'CELULAR_INVALIDO' THEN RAISE EXCEPTION 'aceitou telefone fixo'; END IF;
 IF public.solicitar_acesso_com_dados(c,'Maria da Silva','52998224725','')->>'codigo' <> 'CELULAR_INVALIDO' THEN RAISE EXCEPTION 'aceitou celular vazio'; END IF;
 IF (public.reservar_upload_cnh(b,'jpg')->>'sucesso')::boolean THEN RAISE EXCEPTION 'reservou CNH sem pedido'; END IF;
 IF EXISTS(SELECT 1 FROM public.solicitacoes_acesso WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'erro deixou pedido pela metade'; END IF;
 r := public.solicitar_acesso_com_dados(c,'  Maria   da Silva ','529.982.247-25','(48) 99999-8888');
 IF r->>'codigo' <> 'SOLICITACAO_REGISTRADA' THEN RAISE EXCEPTION 'pedido não entrou: %', r; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.motoristas_identificacao WHERE user_id=auth.uid() AND nome='Maria da Silva' AND cpf='52998224725' AND cnh_storage_path IS NULL) THEN RAISE EXCEPTION 'dados não gravados'; END IF;
 -- Corrigir antes da aprovação é permitido.
 PERFORM public.solicitar_acesso_com_dados(c,'Maria da Silva Souza','52998224725');
 IF (SELECT nome FROM public.motoristas_identificacao WHERE user_id=auth.uid()) <> 'Maria da Silva Souza' THEN RAISE EXCEPTION 'correção não gravada'; END IF;
 IF public.reservar_upload_cnh(b,'exe')->>'codigo' <> 'EXTENSAO_INVALIDA' THEN RAISE EXCEPTION 'aceitou extensão errada'; END IF;
 caminho := public.reservar_upload_cnh(b,'jpg')->>'storage_path';
 IF public.anexar_minha_cnh(b,caminho)->>'codigo' <> 'ARQUIVO_INVALIDO' THEN RAISE EXCEPTION 'anexou arquivo que não chegou'; END IF;
 IF public.anexar_minha_cnh(b,'qualquer/caminho.jpg')->>'codigo' <> 'ARQUIVO_NAO_RESERVADO' THEN RAISE EXCEPTION 'anexou caminho inventado'; END IF;
 PERFORM set_config('teste.cnh1',caminho,true);
 PERFORM set_config('teste.cnh2',public.reservar_upload_cnh(b,'pdf')->>'storage_path',true);
 PERFORM set_config('teste.cnh3',public.reservar_upload_cnh(b,'png')->>'storage_path',true);
 BEGIN UPDATE public.motoristas_identificacao SET cpf='11144477735'; RAISE EXCEPTION 'alterou direto na tabela'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
INSERT INTO storage.objects(bucket_id,name,metadata) VALUES
 ('veiculos-documentos',current_setting('teste.cnh1'),'{"size":500,"mimetype":"image/jpeg"}'),
 ('veiculos-documentos',current_setting('teste.cnh2'),'{"size":700,"mimetype":"application/pdf"}'),
 ('veiculos-documentos',current_setting('teste.cnh3'),'{"size":700,"mimetype":"image/png"}');
DO $$ BEGIN IF (SELECT nome FROM public.perfis_usuarios WHERE id='12121212-0000-0000-0000-000000000001') <> 'Maria da Silva Souza' THEN RAISE EXCEPTION 'gestor ainda veria o nome da conta'; END IF;
 -- A correção do nome, sem celular, não apagou o celular já enviado.
 IF (SELECT telefone FROM public.perfis_usuarios WHERE id='12121212-0000-0000-0000-000000000001') IS DISTINCT FROM '48999998888' THEN RAISE EXCEPTION 'celular não chegou ao perfil'; END IF; END $$;
SET LOCAL ROLE authenticated;
DO $$ DECLARE b uuid := '22222222-2222-2222-2222-222222222222'; BEGIN
 IF (public.anexar_minha_cnh(b,current_setting('teste.cnh1'))->>'sucesso')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'CNH não anexada'; END IF;
 IF (public.anexar_minha_cnh(b,current_setting('teste.cnh1'))->>'sucesso')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'repetir o envio deu erro'; END IF;
 IF (public.descartar_evidencia_temporaria(current_setting('teste.cnh1'))->>'sucesso')::boolean THEN RAISE EXCEPTION 'descartou CNH em uso'; END IF;
 IF (public.anexar_minha_cnh(b,current_setting('teste.cnh2'))->>'sucesso')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'CNH não trocada'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT status FROM public.storage_limpeza_fila WHERE storage_path=current_setting('teste.cnh1')) <> 'pendente' THEN RAISE EXCEPTION 'CNH antiga não foi para limpeza'; END IF;
 IF (SELECT status FROM public.storage_limpeza_fila WHERE storage_path=current_setting('teste.cnh2')) <> 'vinculado' THEN RAISE EXCEPTION 'CNH nova sem vínculo'; END IF;
END $$;

-- Mesmo CPF em outra conta: nada fica gravado, e outro motorista não lê os dados.
SELECT set_config('request.jwt.claim.sub','12121212-0000-0000-0000-000000000002',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE c text := current_setting('teste.codigo'); BEGIN
 IF public.solicitar_acesso_com_dados(c,'João Pereira','52998224725')->>'codigo' <> 'CPF_EM_USO' THEN RAISE EXCEPTION 'aceitou CPF de outro motorista'; END IF;
 IF EXISTS(SELECT 1 FROM public.solicitacoes_acesso WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'CPF repetido deixou pedido'; END IF;
 IF EXISTS(SELECT 1 FROM public.motoristas_identificacao) THEN RAISE EXCEPTION 'motorista leu dados de outro'; END IF;
 IF (public.anexar_minha_cnh('22222222-2222-2222-2222-222222222222',current_setting('teste.cnh3'))->>'sucesso')::boolean THEN RAISE EXCEPTION 'usou o arquivo de outro'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT nome FROM public.perfis_usuarios WHERE id='12121212-0000-0000-0000-000000000002') <> 'Outro' THEN RAISE EXCEPTION 'CPF repetido mudou o nome'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ec_private.convite_falhas WHERE chave='u:12121212-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'CPF repetido não contou no limite'; END IF;
END $$;

-- Gestor de outra empresa não lê; o da empresa lê.
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.motoristas_identificacao) THEN RAISE EXCEPTION 'gestor de outra empresa leu'; END IF; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',(SELECT user_id::text FROM public.empresa_membros WHERE empresa_id='22222222-2222-2222-2222-222222222222' AND papel IN ('admin','gestor') AND status='aprovado' LIMIT 1),true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.motoristas_identificacao) <> 1 THEN RAISE EXCEPTION 'gestor da empresa não leu'; END IF; END $$;
RESET ROLE;

-- Recusado: pede de novo, com os dados corrigidos e uma CNH nova.
UPDATE public.empresa_membros SET status='rejeitado' WHERE user_id='12121212-0000-0000-0000-000000000001';
UPDATE public.solicitacoes_acesso SET status='rejeitado' WHERE user_id='12121212-0000-0000-0000-000000000001';
SELECT set_config('request.jwt.claim.sub','12121212-0000-0000-0000-000000000001',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE b uuid := '22222222-2222-2222-2222-222222222222'; BEGIN
 IF public.solicitar_acesso_com_dados(current_setting('teste.codigo'),'Maria da Silva Souza','52998224725','48999998888')->>'codigo' <> 'SOLICITACAO_REGISTRADA' THEN RAISE EXCEPTION 'recusado não refez o pedido'; END IF;
 IF (SELECT cnh_storage_path FROM public.motoristas_identificacao WHERE user_id=auth.uid()) IS NOT NULL THEN RAISE EXCEPTION 'CNH recusada continuou valendo'; END IF;
 IF (public.anexar_minha_cnh(b,current_setting('teste.cnh3'))->>'sucesso')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'CNH nova não entrou'; END IF;
 PERFORM set_config('teste.cnh3',public.reservar_upload_cnh(b,'png')->>'storage_path',true);
END $$;
RESET ROLE;

-- Aprovado: nome, CPF e CNH conferidos não mudam mais.
UPDATE public.empresa_membros SET status='aprovado' WHERE user_id='12121212-0000-0000-0000-000000000001';
SELECT set_config('request.jwt.claim.sub','12121212-0000-0000-0000-000000000001',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 PERFORM public.solicitar_acesso_com_dados(current_setting('teste.codigo'),'Nome Trocado','11144477735');
 IF NOT EXISTS(SELECT 1 FROM public.motoristas_identificacao WHERE nome='Maria da Silva Souza' AND cpf='52998224725') THEN RAISE EXCEPTION 'aprovado trocou os dados'; END IF;
 IF public.anexar_minha_cnh('22222222-2222-2222-2222-222222222222',current_setting('teste.cnh3'))->>'codigo' <> 'CNH_CONFERIDA' THEN RAISE EXCEPTION 'aprovado trocou a CNH'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('anon','public.motoristas_identificacao','SELECT') OR has_function_privilege('anon','public.solicitar_acesso_com_dados(text,text,text,text)','EXECUTE')
  OR has_function_privilege('anon','public.reservar_upload_cnh(uuid,text)','EXECUTE') OR has_function_privilege('anon','public.anexar_minha_cnh(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'visitante tem acesso'; END IF;
END $$;
ROLLBACK;
