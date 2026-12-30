-- A gestão recusa por item; cada correção resolve só o seu item; tudo corrigido volta para a análise.
BEGIN;
CREATE FUNCTION pg_temp.enviar(carro uuid, tipo text, angulo text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE empresa uuid; dono uuid; caminho text; r jsonb; ext text := CASE WHEN tipo='crlv' THEN 'pdf' ELSE 'jpg' END; BEGIN
 SELECT empresa_id,user_id INTO empresa,dono FROM public.veiculos_motoristas WHERE id=carro;
 PERFORM set_config('request.jwt.claim.sub',dono::text,true);
 caminho := public.reservar_upload_evidencia(empresa,tipo,'x.'||ext,angulo)->>'storage_path';
 INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',caminho,jsonb_build_object('size',500,'mimetype',CASE WHEN ext='pdf' THEN 'application/pdf' ELSE 'image/jpeg' END));
 r := public.anexar_documento_veiculo(carro,tipo,'x.'||ext,caminho,500,angulo);
 IF r->>'sucesso'<>'true' THEN RAISE EXCEPTION 'envio falhou: %',r; END IF;
END $$;
CREATE FUNCTION pg_temp.recusar(carro uuid, itens jsonb, obs text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
 RETURN public.recusar_veiculo_motorista(carro,(SELECT revisao FROM public.veiculos_motoristas WHERE id=carro),itens,obs);
END $$;
DO $$ DECLARE carro uuid; r jsonb; v public.veiculos_motoristas%ROWTYPE; a text; dados jsonb := '{"empresa_id":"11111111-1111-1111-1111-111111111111","tipo_veiculo":"carro","marca":"Fiat","modelo":"Uno","placa":"ABC1D23"}'; BEGIN
 SELECT id INTO carro FROM public.veiculos_motoristas WHERE user_id='cccccccc-cccc-cccc-cccc-cccccccccccc';
 FOREACH a IN ARRAY ARRAY['frente','lado_direito','lado_esquerdo','traseira'] LOOP PERFORM pg_temp.enviar(carro,'foto_veiculo',a); END LOOP;
 PERFORM pg_temp.enviar(carro,'crlv');
 -- Pedidos inválidos não mudam nada.
 IF pg_temp.recusar(carro,'{"teto":"Escura"}')->>'codigo'<>'ITENS_INVALIDOS' THEN RAISE EXCEPTION 'aceitou item inventado'; END IF;
 IF pg_temp.recusar(carro,'{"frente":1}')->>'codigo'<>'ITENS_INVALIDOS' THEN RAISE EXCEPTION 'aceitou motivo que não é texto'; END IF;
 IF pg_temp.recusar(carro,'{}')->>'codigo'<>'MOTIVO_OBRIGATORIO' THEN RAISE EXCEPTION 'recusou sem motivo'; END IF;
 PERFORM set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
 IF public.recusar_veiculo_motorista(carro,(SELECT revisao FROM public.veiculos_motoristas WHERE id=carro),'{"frente":"Escura"}')->>'codigo'<>'ACESSO_NEGADO' THEN RAISE EXCEPTION 'outra empresa recusou'; END IF;
 IF (SELECT itens_recusados FROM public.veiculos_motoristas WHERE id=carro)<>'{}' THEN RAISE EXCEPTION 'recusa negada deixou marca'; END IF;

 -- Duas fotos e o documento.
 r := pg_temp.recusar(carro,'{"frente":"Escura ou borrada","traseira":"Placa não aparece","crlv":"Vencido"}','Mande com luz do dia.');
 IF r->>'sucesso'<>'true' THEN RAISE EXCEPTION 'recusa falhou: %',r; END IF;
 SELECT * INTO v FROM public.veiculos_motoristas WHERE id=carro;
 IF v.motivo_rejeicao<>'Foto da frente: escura ou borrada. Foto da traseira: placa não aparece. Documento (CRLV): vencido. Mande com luz do dia.' THEN RAISE EXCEPTION 'motivo: %',v.motivo_rejeicao; END IF;
 IF (SELECT count(*) FROM public.veiculos_documentos WHERE veiculo_id=carro AND status_analise='rejeitado')<>3
  OR (SELECT status_analise FROM public.veiculos_documentos WHERE veiculo_id=carro AND angulo_foto='lado_direito')<>'pendente' THEN RAISE EXCEPTION 'marcou foto que estava boa'; END IF;
 PERFORM pg_temp.enviar(carro,'foto_veiculo','frente');
 PERFORM pg_temp.enviar(carro,'foto_veiculo','lado_direito'); -- não pedida: não conta
 SELECT * INTO v FROM public.veiculos_motoristas WHERE id=carro;
 IF v.status_analise<>'rejeitado' OR v.itens_recusados<>'{"traseira":"Placa não aparece","crlv":"Vencido"}' THEN RAISE EXCEPTION 'meia correção: % %',v.status_analise,v.itens_recusados; END IF;
 PERFORM pg_temp.enviar(carro,'crlv'); PERFORM pg_temp.enviar(carro,'foto_veiculo','traseira');
 SELECT * INTO v FROM public.veiculos_motoristas WHERE id=carro;
 IF v.status_analise<>'pendente' OR v.motivo_rejeicao IS NOT NULL OR v.itens_recusados<>'{}' THEN RAISE EXCEPTION 'corrigido continuou recusado'; END IF;
 IF public.obter_meu_status_acesso()->>'veiculo_status'<>'pendente' THEN RAISE EXCEPTION 'motorista ainda vê recusado'; END IF;

 -- Dados e foto: salvar os dados não libera a foto que falta.
 PERFORM pg_temp.recusar(carro,'{"dados":"Placa errada","frente":"Escura ou borrada"}');
 PERFORM set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
 PERFORM public.cadastrar_meu_veiculo(dados);
 SELECT * INTO v FROM public.veiculos_motoristas WHERE id=carro;
 IF v.status_analise<>'rejeitado' OR v.itens_recusados<>'{"frente":"Escura ou borrada"}' OR v.motivo_rejeicao IS NULL THEN RAISE EXCEPTION 'dados liberaram a foto'; END IF;
 PERFORM pg_temp.enviar(carro,'foto_veiculo','frente');
 IF (SELECT status_analise FROM public.veiculos_motoristas WHERE id=carro)<>'pendente' THEN RAISE EXCEPTION 'dados e foto não voltaram'; END IF;
 -- Só dados: a foto sozinha não resolve.
 PERFORM pg_temp.recusar(carro,'{"dados":"Placa errada"}'); PERFORM pg_temp.enviar(carro,'foto_veiculo','frente');
 IF (SELECT status_analise FROM public.veiculos_motoristas WHERE id=carro)<>'rejeitado' THEN RAISE EXCEPTION 'foto resolveu os dados'; END IF;
 PERFORM public.cadastrar_meu_veiculo(dados);
 IF (SELECT status_analise FROM public.veiculos_motoristas WHERE id=carro)<>'pendente' THEN RAISE EXCEPTION 'dados corrigidos não voltaram'; END IF;

 -- Recusa geral, também a do painel antigo: qualquer correção volta para a análise.
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
 PERFORM public.analisar_veiculo_motorista(carro,false,(SELECT revisao FROM public.veiculos_motoristas WHERE id=carro),'imagens ilegíveis');
 PERFORM pg_temp.enviar(carro,'foto_veiculo','frente');
 IF (SELECT status_analise FROM public.veiculos_motoristas WHERE id=carro)<>'pendente' OR EXISTS(SELECT 1 FROM public.veiculos_documentos WHERE veiculo_id=carro AND status_analise='rejeitado') THEN RAISE EXCEPTION 'recusa antiga ficou presa'; END IF;

 -- Aprovar depois de recusar limpa a lista.
 PERFORM pg_temp.recusar(carro,'{"frente":"Escura ou borrada"}');
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
 r := public.analisar_veiculo_motorista(carro,true,(SELECT revisao FROM public.veiculos_motoristas WHERE id=carro));
 IF r->>'sucesso'<>'true' OR (SELECT itens_recusados FROM public.veiculos_motoristas WHERE id=carro)<>'{}' THEN RAISE EXCEPTION 'aprovação: %',r; END IF;
END $$;
DO $$ BEGIN IF has_function_privilege('anon','public.recusar_veiculo_motorista(uuid,integer,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'visitante recusa'; END IF; END $$;
ROLLBACK;
