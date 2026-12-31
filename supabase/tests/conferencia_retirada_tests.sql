-- Conferir pacotes e cancelar pedido que está com o motorista. Usa o veículo aprovado do teste de pedidos.
BEGIN;
DO $$
DECLARE company uuid:='11111111-1111-1111-1111-111111111111'; driver uuid:='c1000000-0000-0000-0000-000000000001';
 gestor text:='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; motorista text:='cccccccc-cccc-cccc-cccc-cccccccccccc';
 car uuid; angle text; res jsonb; p text; rev int; addr uuid; rt uuid; ids uuid[]:='{}'; i int; novo uuid; r jsonb; hist int; media numeric; feitas int;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',motorista,true);
 SELECT id INTO car FROM public.veiculos_motoristas WHERE user_id=auth.uid();
 FOREACH angle IN ARRAY ARRAY['frente','lado_direito','lado_esquerdo','traseira'] LOOP
  res:=public.reservar_upload_evidencia(company,'foto_veiculo',angle||'.jpg',angle); p:=res->>'storage_path';
  INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',p,'{"size":500,"mimetype":"image/jpeg"}');
  PERFORM public.anexar_documento_veiculo(car,'foto_veiculo',angle||'.jpg',p,500,angle);
 END LOOP;
 res:=public.reservar_upload_evidencia(company,'crlv','crlv.pdf'); p:=res->>'storage_path';
 INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',p,'{"size":500,"mimetype":"application/pdf"}');
 PERFORM public.anexar_documento_veiculo(car,'crlv','crlv.pdf',p,500);
 PERFORM set_config('request.jwt.claim.sub',gestor,true);
 SELECT revisao INTO rev FROM public.veiculos_motoristas WHERE id=car;
 PERFORM public.analisar_veiculo_motorista(car,true,rev);
 UPDATE public.rotas_planejadas SET status='concluida' WHERE motorista_id=driver AND status IN ('planejada','em_execucao');
 INSERT INTO public.clientes_enderecos(empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude)
 VALUES(company,'Conferência','Rua C','1','Centro','Palhoça','88000000',-27.6,-48.6) RETURNING id INTO addr;
 INSERT INTO public.rotas_planejadas(empresa_id,motorista_id,status,idempotency_key,distancia_original_km,tempo_original_minutos,distancia_otimizada_km,tempo_otimizado_minutos,percentual_economia_km,percentual_economia_tempo,ordem_paradas_json) VALUES(company,driver,'planejada','conf-1',10,20,10,20,0,0,'[]') RETURNING id INTO rt;
 FOR i IN 1..5 LOOP
  INSERT INTO public.entregas(empresa_id,motorista_id,rota_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,status,tipo_tarefa,ordem_na_rota)
  VALUES(company,driver,rt,addr,'CONF-'||i,'Cliente '||i,'atribuida','entrega',i) RETURNING id INTO novo; ids:=ids||novo;
 END LOOP;
 INSERT INTO public.pedidos_fluxo(entrega_id,empresa_id,motorista_id,lote_id) SELECT unnest(ids),company,driver,rt;
 SELECT tempo_medio_minutos,total_entregas_realizadas INTO media,feitas FROM public.clientes_enderecos WHERE id=addr;

 PERFORM set_config('request.jwt.claim.sub',motorista,true);
 BEGIN PERFORM public.conferir_retirada_pedidos(ids[1:1],'[]'); RAISE EXCEPTION 'FURO aceitou sem aceite';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'FURO%' THEN RAISE; END IF; END;
 PERFORM public.aceitar_pedidos_motorista(ids);
 -- Tudo ou nada: motivo inválido não libera os outros.
 BEGIN PERFORM public.conferir_retirada_pedidos(ids[1:3],jsonb_build_array(jsonb_build_object('id',ids[4],'motivo','x'))); RAISE EXCEPTION 'FURO motivo';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'FURO%' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM public.pedidos_fluxo WHERE entrega_id=ANY(ids) AND etapa<>'aguardando_retirada') THEN RAISE EXCEPTION 'liberou pela metade'; END IF;
 PERFORM set_config('request.jwt.claim.sub','ffffffff-ffff-ffff-ffff-ffffffffffff',true);
 BEGIN PERFORM public.conferir_retirada_pedidos(ids,'[]'); RAISE EXCEPTION 'FURO outro motorista';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'FURO%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',motorista,true);
 FOR i IN 1..2 LOOP -- a segunda vez é a resposta que se perdeu
  r:=public.conferir_retirada_pedidos(ARRAY[ids[1],ids[3],ids[4],ids[5]],jsonb_build_array(jsonb_build_object('id',ids[2],'motivo','nao_pronto')));
 END LOOP;
 IF (SELECT count(*) FROM public.pedidos_fluxo WHERE entrega_id=ANY(ids) AND retirado_em IS NOT NULL)<>4 THEN RAISE EXCEPTION 'retirada errada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.entregas WHERE id=ids[2] AND status='tentativa_falha' AND rota_id IS NULL) THEN RAISE EXCEPTION 'faltante ficou na rota'; END IF;
 IF (SELECT array_agg(ordem_na_rota ORDER BY ordem_na_rota) FROM public.entregas WHERE rota_id=rt)<>ARRAY[1,2,3,4] THEN RAISE EXCEPTION 'ordem com buraco'; END IF;
 IF (SELECT jsonb_array_length(ordem_paradas_json) FROM public.rotas_planejadas WHERE id=rt)<>4 THEN RAISE EXCEPTION 'mapa desatualizado'; END IF;
 SELECT count(*) INTO hist FROM public.historico_atendimentos WHERE entrega_id=ids[2] AND motivo_falha='Pedido não estava pronto na retirada' AND NOT sucesso;
 IF hist<>1 THEN RAISE EXCEPTION 'histórico do faltante: %',hist; END IF;
 IF (SELECT (tempo_medio_minutos,total_entregas_realizadas) IS DISTINCT FROM (media,feitas) FROM public.clientes_enderecos WHERE id=addr) THEN RAISE EXCEPTION 'mexeu nas médias'; END IF;

 -- A gestão resolve com o que já existia.
 BEGIN PERFORM public.cancelar_pedido_com_motorista(ids[1]); RAISE EXCEPTION 'FURO motorista cancelou';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'FURO%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',gestor,true);
 r:=public.tentar_entrega_novamente(ids[2],driver);
 IF r->>'sucesso' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'não reenviou: %',r; END IF;
 novo:=(r->>'nova_entrega_id')::uuid;
 UPDATE public.push_dispositivos SET ativo=false;
 INSERT INTO public.push_dispositivos(id,user_id,empresa_id,token) VALUES('99999999-0000-0000-0000-000000000028',motorista::uuid,company,'token-de-teste-cancelamento');
 DELETE FROM public.push_envios;
 -- Oferta que o motorista nem aceitou: some, e a rota vazia não fica aberta.
 PERFORM public.cancelar_pedido_com_motorista(novo);
 IF EXISTS(SELECT 1 FROM public.push_envios WHERE tipo='pedido_cancelado') THEN RAISE EXCEPTION 'avisou pedido que ele nem aceitou'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.entregas WHERE id=novo AND status='cancelada' AND rota_id IS NULL) THEN RAISE EXCEPTION 'oferta cancelada'; END IF;
 IF EXISTS(SELECT 1 FROM public.rotas_planejadas WHERE motorista_id=driver AND id<>rt AND status IN ('planejada','em_execucao')) THEN RAISE EXCEPTION 'rota vazia aberta'; END IF;
 -- Com outra rota aberta ele continua em rota; sem nenhuma, volta a ficar livre.
 IF (SELECT status FROM public.motoristas WHERE id=driver)<>(CASE WHEN EXISTS(SELECT 1 FROM public.rotas_planejadas WHERE motorista_id=driver AND status IN ('planejada','em_execucao')) THEN 'em_rota' ELSE 'disponivel' END) THEN RAISE EXCEPTION 'situação do motorista após cancelar oferta'; END IF;
 -- Sem nenhuma outra rota, cancelar o que nunca foi iniciado libera o motorista (tudo desfeito no fim).
 BEGIN
  UPDATE public.rotas_planejadas SET status='concluida' WHERE motorista_id=driver AND status IN ('planejada','em_execucao');
  r:=public.enviar_pedidos_motorista(jsonb_build_object('empresa_id',company,'motorista_id',driver,'idempotency_key','livre-28',
   'paradas',jsonb_build_array(jsonb_build_object('cliente_endereco_id',addr,'destinatario_nome','Livre'))));
  SELECT id INTO novo FROM public.entregas WHERE rota_id=(r->>'rota_id')::uuid;
  IF (SELECT status FROM public.motoristas WHERE id=driver)<>'em_rota' THEN RAISE EXCEPTION 'envio não marcou em rota: %',r; END IF;
  PERFORM public.cancelar_pedido_com_motorista(novo);
  IF (SELECT status FROM public.motoristas WHERE id=driver)<>'disponivel' THEN RAISE EXCEPTION 'motorista preso em rota sem nenhuma rota'; END IF;
  RAISE EXCEPTION 'DESFAZ';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'DESFAZ' THEN RAISE; END IF; END;

 PERFORM set_config('request.jwt.claim.sub',motorista,true);
 -- Início sem internet: vale a hora do toque; relógio adiantado ou muito atrasado é corrigido; repetir não muda.
 UPDATE public.rotas_planejadas SET created_at=now()-interval '3 hours' WHERE id=rt;
 PERFORM set_config('request.jwt.claim.sub','ffffffff-ffff-ffff-ffff-ffffffffffff',true);
 r:=public.iniciar_rota_em(rt,now()-interval '1 hour');
 IF r->>'sucesso'='true' OR (SELECT status FROM public.rotas_planejadas WHERE id=rt)<>'planejada' THEN RAISE EXCEPTION 'outro usuário iniciou'; END IF;
 PERFORM set_config('request.jwt.claim.sub',motorista,true);
 r:=public.iniciar_rota_em(rt,now()-interval '1 hour');
 IF r->>'codigo'<>'ROTA_INICIADA' OR (SELECT iniciada_em FROM public.rotas_planejadas WHERE id=rt)<>now()-interval '1 hour' THEN RAISE EXCEPTION 'hora do início: %',r; END IF;
 r:=public.iniciar_rota_em(rt,now()-interval '2 hours');
 IF r->>'sucesso'<>'true' OR (SELECT iniciada_em FROM public.rotas_planejadas WHERE id=rt)<>now()-interval '1 hour' THEN RAISE EXCEPTION 'repetir mudou a hora'; END IF;
 FOR i IN 1..2 LOOP
  UPDATE public.rotas_planejadas SET status='planejada',iniciada_em=NULL WHERE id=rt;
  PERFORM public.iniciar_rota_em(rt,now()+(CASE i WHEN 1 THEN 1 ELSE -1 END)*interval '1 day');
  IF (SELECT iniciada_em FROM public.rotas_planejadas WHERE id=rt)<>(CASE i WHEN 1 THEN now() ELSE now()-interval '3 hours' END) THEN RAISE EXCEPTION 'relógio errado %',i; END IF;
 END LOOP;
 IF has_function_privilege('anon','public.iniciar_rota_em(uuid,timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'anon inicia rota'; END IF;
 PERFORM public.iniciar_atendimento_entrega(ids[1],now());
 PERFORM set_config('request.jwt.claim.sub',gestor,true);
 BEGIN PERFORM public.cancelar_pedido_com_motorista(ids[1]); RAISE EXCEPTION 'FURO cancelou com motorista no local';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%já chegou%' THEN RAISE; END IF; END;
 PERFORM public.cancelar_pedido_com_motorista(ids[3]);
 PERFORM public.cancelar_pedido_com_motorista(ids[3]);
 IF (SELECT count(*) FROM public.push_envios WHERE evento='cancelado:'||ids[3] AND rota_id=rt AND quantidade=1 AND tipo='cancelado_com_pacote' AND proxima_tentativa>now())<>1 THEN RAISE EXCEPTION 'aviso de cancelamento'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.entregas WHERE id=ids[3] AND status='cancelada' AND rota_id=rt) THEN RAISE EXCEPTION 'cancelado sumiu da rota'; END IF;
 PERFORM set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
 BEGIN PERFORM public.cancelar_pedido_com_motorista(ids[4]); RAISE EXCEPTION 'FURO outra empresa cancelou';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%Sem permissão%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',motorista,true);
 PERFORM public.concluir_atendimento_entrega(ids[1],true,now(),now(),'{"recebedor_tipo":"zelador"}');
 PERFORM public.concluir_atendimento_entrega(ids[4],true,now(),now(),'{"recebedor_tipo":"zelador"}');
 r:=public.concluir_rota(rt);
 IF r->>'sucesso'='true' THEN RAISE EXCEPTION 'fechou com parada aberta'; END IF;
 PERFORM public.concluir_atendimento_entrega(ids[5],true,now(),now(),'{"recebedor_tipo":"zelador"}');
 r:=public.concluir_rota_em(rt,now()-interval '20 minutes');
 IF r->>'sucesso' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'cancelada prendeu a rota: %',r; END IF;
 IF (SELECT concluida_em FROM public.rotas_planejadas WHERE id=rt)<>now()-interval '20 minutes' THEN RAISE EXCEPTION 'hora do fim'; END IF;
 PERFORM public.concluir_rota_em(rt,now()+interval '1 day');
 IF (SELECT concluida_em FROM public.rotas_planejadas WHERE id=rt)<>now() THEN RAISE EXCEPTION 'fim no futuro'; END IF;
 PERFORM public.concluir_rota_em(rt,now()-interval '9 days');
 IF (SELECT concluida_em<>iniciada_em FROM public.rotas_planejadas WHERE id=rt) THEN RAISE EXCEPTION 'fim antes do início'; END IF;
 -- A rota já fechou, mas o aviso de cancelamento ainda precisa chegar.
 UPDATE public.push_envios SET proxima_tentativa=now() WHERE tipo='cancelado_com_pacote';
 IF NOT EXISTS(SELECT 1 FROM public.reivindicar_push_envios(10) WHERE tipo='cancelado_com_pacote') THEN RAISE EXCEPTION 'aviso se perdeu'; END IF;
 IF has_function_privilege('anon','public.concluir_rota_em(uuid,timestamptz)','EXECUTE') OR has_function_privilege('authenticated','ec_private.avisar_cancelamento(uuid,uuid,boolean)','EXECUTE') THEN RAISE EXCEPTION 'permissão a mais'; END IF;
 IF has_function_privilege('anon','public.conferir_retirada_pedidos(uuid[],jsonb)','EXECUTE') OR has_function_privilege('anon','public.cancelar_pedido_com_motorista(uuid)','EXECUTE')
  OR has_function_privilege('authenticated','ec_private.reorganizar_rota(uuid)','EXECUTE') THEN RAISE EXCEPTION 'permissões excessivas'; END IF;
END $$;
ROLLBACK;
