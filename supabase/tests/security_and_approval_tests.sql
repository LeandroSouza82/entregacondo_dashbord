-- Testes relacionais de metadados: não criam binários nem usam a API HTTP do Storage.
-- Executar somente em Supabase local/staging isolado, ou via npm run test:db.
BEGIN;
CREATE TEMP TABLE regression_results(name text NOT NULL);
CREATE FUNCTION pg_temp.check_result(ok boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF ok IS NOT TRUE THEN RAISE EXCEPTION 'REGRESSÃO: %',message; END IF;
    INSERT INTO regression_results VALUES(message);
END $$;
DO $tests$
DECLARE
    company_a uuid := '11111111-1111-1111-1111-111111111111';
    company_b uuid := '22222222-2222-2222-2222-222222222222';
    driver_a uuid := 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    admin_a uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    admin_b uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    outsider uuid := 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
    candidate uuid := '99999999-9999-9999-9999-999999999999';
    car_id uuid; candidate_car uuid; doc_id uuid; front_id uuid;
    fila_id uuid; request_id uuid; addr_id uuid; route_id uuid; delivery_id uuid;
    reservation jsonb; result jsonb; claim record; claim2 record;
    angle text; storage_path_value text; count_before bigint; count_after bigint; revision int;
    expected_denial boolean; n int;
BEGIN
    PERFORM set_config('request.jwt.claim.sub',admin_a::text,true);
    result := public.salvar_cliente_endereco(jsonb_build_object('empresa_id',company_a,'nome_identificador','Novo cliente','endereco_completo','Endereço informado','latitude',-27.5,'longitude',-48.5));
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'gestor salva endereço pelo RPC');
    result := public.salvar_cliente_endereco(jsonb_build_object('empresa_id',company_b,'nome_identificador','Outra empresa','endereco_completo','Endereço informado','latitude',-27.5,'longitude',-48.5));
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean=false,'gestor não grava cliente de outra empresa');
    PERFORM set_config('request.jwt.claim.sub',outsider::text,true);
    result := public.salvar_cliente_endereco(jsonb_build_object('empresa_id',company_a,'nome_identificador','Sem vínculo','endereco_completo','Endereço informado','latitude',-27.5,'longitude',-48.5));
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean=false,'conta sem vínculo não grava cliente');
    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    SELECT id INTO car_id FROM public.veiculos_motoristas WHERE user_id=driver_a;
    PERFORM pg_temp.check_result(car_id IS NOT NULL,'cadastro funciona após instalação/atualização');
    PERFORM pg_temp.check_result(
        NOT has_function_privilege('anon','public.iniciar_rota(uuid)','EXECUTE')
        AND NOT has_function_privilege('anon','public.concluir_rota(uuid)','EXECUTE')
        AND NOT has_function_privilege('anon','public.registrar_limpeza_storage_executada(uuid,uuid,boolean,text)','EXECUTE'),
        'anon não executa RPCs sensíveis');
    PERFORM pg_temp.check_result(
        to_regprocedure('public.registrar_limpeza_storage_executada(uuid,boolean,text)') IS NULL
        AND to_regprocedure('public.reivindicar_itens_limpeza_storage(integer)') IS NULL,
        'assinaturas antigas de limpeza foram removidas');

    PERFORM pg_temp.check_result(NOT has_function_privilege('anon','public.bootstrap_primeiro_gestor(text,text,text)','EXECUTE')
        AND NOT has_function_privilege('authenticated','public.bootstrap_primeiro_gestor(text,text,text)','EXECUTE'),
        'bootstrap administrativo restrito à service_role');
    PERFORM pg_temp.check_result(to_regprocedure('public.aprovar_solicitacao_motorista(uuid,uuid)') IS NULL,
        'aprovação legada de dois argumentos não pode contornar o contrato');

    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    FOREACH angle IN ARRAY ARRAY['frente','lado_direito','lado_esquerdo','traseira'] LOOP
        reservation:=public.reservar_upload_evidencia(company_a,'foto_veiculo',angle||'.jpg',angle);
        PERFORM pg_temp.check_result((reservation->>'sucesso')::boolean,'reserva de foto '||angle);
        storage_path_value:=reservation->>'storage_path';
        -- Fixture SQL de metadados sob o papel real da política.
        PERFORM set_config('role','authenticated',true);
        INSERT INTO storage.objects(bucket_id,name,metadata)
        VALUES('veiculos-documentos',storage_path_value,'{"size":500,"mimetype":"image/jpeg"}');
        PERFORM set_config('role','postgres',true);
        result:=public.anexar_documento_veiculo(car_id,'foto_veiculo',angle||'.jpg',storage_path_value,500,angle);
        PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'anexação reservada '||angle);
        IF angle='frente' THEN front_id:=(result->>'documento_id')::uuid; END IF;
    END LOOP;
    reservation:=public.reservar_upload_evidencia(company_a,'crlv','crlv.pdf');
    storage_path_value:=reservation->>'storage_path';
    INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',storage_path_value,'{"size":500,"mimetype":"application/pdf"}');
    result:=public.anexar_documento_veiculo(car_id,'crlv','crlv.pdf',storage_path_value,500);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'CRLV reservado vinculado');
    doc_id:=(result->>'documento_id')::uuid;
    PERFORM set_config('request.jwt.claim.sub',admin_a::text,true);
    SELECT revisao INTO revision FROM public.veiculos_motoristas WHERE id=car_id;
    result:=public.analisar_veiculo_motorista(car_id,true,revision-1);
    PERFORM pg_temp.check_result(result->>'codigo'='REVISAO_DESATUALIZADA','aprovação recusa revisão antiga');
    result:=public.analisar_veiculo_motorista(car_id,true,revision);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'veículo completo pode ser aprovado');

    -- Uma confirmação não pode mudar uma reserva nem um arquivo vinculado.
    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    SELECT id INTO fila_id FROM public.storage_limpeza_fila WHERE storage_path=storage_path_value;
    result:=public.registrar_limpeza_storage_executada(fila_id,gen_random_uuid(),true);
    PERFORM pg_temp.check_result(result->>'codigo'='CLAIM_INVALIDO'
        AND (SELECT status='vinculado' FROM public.storage_limpeza_fila WHERE id=fila_id),
        'confirmação não altera evidência vinculada');
    reservation:=public.reservar_upload_evidencia(company_a,'complementar','reserva.pdf');
    result:=public.registrar_limpeza_storage_executada((reservation->>'fila_id')::uuid,gen_random_uuid(),false);
    PERFORM pg_temp.check_result(result->>'codigo'='CLAIM_INVALIDO','confirmação não altera reserva');

    PERFORM set_config('role','authenticated',true);
    DELETE FROM storage.objects WHERE name=storage_path_value AND bucket_id='veiculos-documentos';
    GET DIAGNOSTICS n=ROW_COUNT;
    PERFORM set_config('role','postgres',true);
    PERFORM pg_temp.check_result(n=0,'RLS bloqueia DELETE de evidência vinculada');
    PERFORM set_config('role','authenticated',true);
    UPDATE storage.objects SET metadata='{"size":1}' WHERE name=storage_path_value;
    GET DIAGNOSTICS n=ROW_COUNT;
    PERFORM set_config('role','postgres',true);
    PERFORM pg_temp.check_result(n=0,'RLS bloqueia sobrescrita');

    result:=public.remover_documento_veiculo(doc_id);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean
        AND (SELECT status_analise='pendente' FROM public.veiculos_motoristas WHERE id=car_id),
        'desvincular CRLV invalida aprovação');
    fila_id:=(result->>'fila_id')::uuid;
    result:=public.remover_documento_veiculo(doc_id);
    PERFORM pg_temp.check_result(result->>'codigo'='DOCUMENTO_NAO_ENCONTRADO','remoção repetida não reabre fila');
    PERFORM set_config('role','authenticated',true);
    DELETE FROM storage.objects WHERE name=storage_path_value;
    GET DIAGNOSTICS n=ROW_COUNT;
    PERFORM set_config('role','postgres',true);
    PERFORM pg_temp.check_result(n=0,'DELETE exige reivindicação prévia');
    SELECT * INTO claim FROM public.reivindicar_itens_limpeza_storage(1,fila_id);
    PERFORM pg_temp.check_result(claim.claim_token IS NOT NULL AND claim.tentativas=1,'claim identifica e conta tentativa');
    result:=public.registrar_limpeza_storage_executada(fila_id,claim.claim_token,true);
    PERFORM pg_temp.check_result(result->>'codigo'='OBJETO_AINDA_PRESENTE','não confirma remoção enquanto metadado existe');
    PERFORM set_config('role','authenticated',true);
    DELETE FROM storage.objects WHERE name=storage_path_value;
    GET DIAGNOSTICS n=ROW_COUNT;
    PERFORM set_config('role','postgres',true);
    PERFORM pg_temp.check_result(n=1,'RLS permite DELETE pelo responsável durante lease');
    result:=public.registrar_limpeza_storage_executada(fila_id,claim.claim_token,true);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean AND result->>'status'='concluido','confirma remoção com token atual');
    result:=public.registrar_limpeza_storage_executada(fila_id,claim.claim_token,false,'resposta repetida');
    PERFORM pg_temp.check_result(result->>'codigo'='JA_CONCLUIDO'
        AND (SELECT tentativas=1 FROM public.storage_limpeza_fila WHERE id=fila_id),
        'repetição não reabre concluído nem conta outra tentativa');

    reservation:=public.reservar_upload_evidencia(company_a,'complementar','falha.pdf');
    fila_id:=(reservation->>'fila_id')::uuid;
    result:=public.descartar_evidencia_temporaria(reservation->>'storage_path');
    UPDATE public.storage_limpeza_fila SET max_tentativas=2 WHERE id=fila_id;
    SELECT * INTO claim FROM public.reivindicar_itens_limpeza_storage(1,fila_id);
    UPDATE public.storage_limpeza_fila SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE id=fila_id;
    SELECT * INTO claim2 FROM public.reivindicar_itens_limpeza_storage(1,fila_id);
    result:=public.registrar_limpeza_storage_executada(fila_id,claim.claim_token,false,'retorno antigo');
    PERFORM pg_temp.check_result(result->>'codigo'='CLAIM_INVALIDO'
        AND (SELECT claim_token=claim2.claim_token AND status='em_processamento' FROM public.storage_limpeza_fila WHERE id=fila_id),
        'token antigo não altera tentativa recuperada');
    result:=public.registrar_limpeza_storage_executada(fila_id,claim2.claim_token,false,'HTTP indisponível');
    PERFORM pg_temp.check_result(result->>'status'='falhou','interrupção e falha consomem limite');
    result:=public.anexar_documento_veiculo(car_id,'complementar','falha.pdf',reservation->>'storage_path',500);
    PERFORM pg_temp.check_result(result->>'codigo'='ARQUIVO_DESCARTADO','falhou não permite reutilizar caminho');
    result:=public.retomar_limpeza_falha(fila_id);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean
        AND (SELECT claim_token IS NULL AND tentativas=0 FROM public.storage_limpeza_fila WHERE id=fila_id),
        'retomada invalida token anterior e preserva auditoria');
    PERFORM pg_temp.check_result((SELECT count(*)>=3 FROM public.auditoria_acessos WHERE detalhes->>'fila_id'=fila_id::text),'tentativas e retomada possuem auditoria');

    reservation:=public.reservar_upload_evidencia(company_a,'complementar','descartado.pdf');
    result:=public.descartar_evidencia_temporaria(reservation->>'storage_path');
    result:=public.anexar_documento_veiculo(car_id,'complementar','descartado.pdf',reservation->>'storage_path',500);
    PERFORM pg_temp.check_result(result->>'codigo'='ARQUIVO_EM_LIMPEZA','descarte impede vinculação posterior');

    -- Isolamento e preservação dos documentos na troca de empresa.
    INSERT INTO public.empresa_membros(empresa_id,user_id,papel,status) VALUES(company_b,driver_a,'motorista','pendente');
    INSERT INTO public.solicitacoes_acesso(empresa_id,user_id,papel_solicitado,status) VALUES(company_b,driver_a,'motorista','pendente');
    result:=public.cadastrar_meu_veiculo(jsonb_build_object('empresa_id',company_b,'tipo_veiculo','carro','marca','X','modelo','Y','placa','ABC1D23'));
    PERFORM pg_temp.check_result(result->>'codigo'='VEICULO_OUTRA_EMPRESA'
        AND (SELECT empresa_id=company_a FROM public.veiculos_motoristas WHERE id=car_id)
        AND (SELECT count(*)=4 FROM public.veiculos_documentos WHERE veiculo_id=car_id AND empresa_id=company_a),
        'troca de empresa recusa e preserva veículo e quatro fotos');
    result:=public.cadastrar_meu_veiculo('{"tipo_veiculo":"carro","marca":"X","modelo":"Y","placa":"ABC1D23"}');
    PERFORM pg_temp.check_result(result->>'codigo'='EMPRESA_OBRIGATORIA','vários vínculos exigem empresa explícita');

    -- Recusa de aprovação não deixa cadastro parcial.
    SELECT id INTO candidate_car FROM public.veiculos_motoristas WHERE user_id=candidate;
    INSERT INTO public.solicitacoes_acesso(empresa_id,user_id,papel_solicitado,status)
    VALUES(company_a,candidate,'motorista','pendente') ON CONFLICT(empresa_id,user_id) DO UPDATE SET status='pendente' RETURNING id INTO request_id;
    SELECT count(*) INTO count_before FROM public.motoristas;
    PERFORM set_config('request.jwt.claim.sub',admin_a::text,true);
    result:=public.aprovar_solicitacao_motorista(request_id,null,true,'Candidato','000',true,99);
    SELECT count(*) INTO count_after FROM public.motoristas;
    PERFORM pg_temp.check_result(result->>'codigo'='REVISAO_DESATUALIZADA' AND count_before=count_after,'aprovação recusada não cria motorista');
    result:=public.aprovar_solicitacao_motorista(request_id,null,true,'Candidato','000',true,null);
    PERFORM pg_temp.check_result(result->>'codigo'='REVISAO_OBRIGATORIA','aprovação do veículo exige revisão');
    INSERT INTO public.solicitacoes_acesso(empresa_id,user_id,papel_solicitado,status)
    VALUES(company_b,candidate,'motorista','pendente') RETURNING id INTO request_id;
    PERFORM set_config('request.jwt.claim.sub',admin_b::text,true);
    result:=public.aprovar_solicitacao_motorista(request_id,null,true,'Candidato','000',true,1);
    PERFORM pg_temp.check_result(result->>'codigo'='VEICULO_OUTRA_EMPRESA','gestor B não aprova veículo de A');

    -- Rotas: usuário sem motorista, gestor de outra empresa e veículo pendente.
    INSERT INTO public.clientes_enderecos(empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude)
    VALUES(company_a,'Condomínio teste','Rua teste','1','Centro','Cidade teste','00000000',0,0) RETURNING id INTO addr_id;
    INSERT INTO public.rotas_planejadas(empresa_id,motorista_id,idempotency_key,distancia_original_km,tempo_original_minutos,distancia_otimizada_km,tempo_otimizado_minutos,percentual_economia_km,percentual_economia_tempo,ordem_paradas_json)
    VALUES(company_a,'c1000000-0000-0000-0000-000000000001','regression',1,1,1,1,0,0,'[]') RETURNING id INTO route_id;
    INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status)
    VALUES(company_a,'TEST-1',addr_id,'Teste','c1000000-0000-0000-0000-000000000001',route_id,'atribuida') RETURNING id INTO delivery_id;
    PERFORM set_config('request.jwt.claim.sub',outsider::text,true);
    result:=public.iniciar_rota(route_id);
    PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','usuário sem motorista não inicia rota');
    result:=public.concluir_rota(route_id);
    PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','usuário sem motorista não conclui rota');
    result:=public.registrar_conclusao_entrega(delivery_id,true);
    PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','usuário sem motorista não baixa entrega');
    PERFORM set_config('request.jwt.claim.sub',admin_b::text,true);
    result:=public.iniciar_rota(route_id);
    PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','gestor de outra empresa não opera rota');
    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    result:=public.iniciar_rota(route_id);
    PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','veículo pendente não é liberado para operar');

    -- Recompor o CRLV por nova reserva e aprovar; o motorista correto passa.
    reservation:=public.reservar_upload_evidencia(company_a,'crlv','novo-crlv.pdf');
    storage_path_value:=reservation->>'storage_path';
    INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',storage_path_value,'{"size":500,"mimetype":"application/pdf"}');
    result:=public.anexar_documento_veiculo(car_id,'crlv','novo-crlv.pdf',storage_path_value,500);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'novo CRLV usa caminho novo');
    SELECT revisao INTO revision FROM public.veiculos_motoristas WHERE id=car_id;
    PERFORM set_config('request.jwt.claim.sub',admin_a::text,true);
    result:=public.analisar_veiculo_motorista(car_id,true,revision);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'reaprovação após recomposição do CRLV');
    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    PERFORM set_config('role','authenticated',true);
    result:=public.iniciar_rota(route_id);
    PERFORM set_config('role','postgres',true);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'motorista atribuído e veículo aprovado inicia rota');
    -- Reorder security and stale-edit protection, using the approved test driver.
    DECLARE
      extra_id uuid; done_id uuid; expected uuid[]; reordered uuid[];
    BEGIN
      UPDATE public.entregas SET ordem_na_rota=1 WHERE id=delivery_id;
      INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status,ordem_na_rota)
      VALUES(company_a,'REORDER-2',addr_id,'Second','c1000000-0000-0000-0000-000000000001',route_id,'atribuida',2) RETURNING id INTO extra_id;
      INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status,ordem_na_rota)
      VALUES(company_a,'REORDER-DONE',addr_id,'Done','c1000000-0000-0000-0000-000000000001',route_id,'entregue',3) RETURNING id INTO done_id;
      expected:=ARRAY[delivery_id,extra_id]; reordered:=ARRAY[extra_id,delivery_id];
      PERFORM set_config('request.jwt.claim.sub',admin_b::text,true);
      result:=public.reordenar_paradas_rota(route_id,reordered,expected);
      PERFORM pg_temp.check_result(result->>'sucesso'='false','other company cannot reorder route');
      PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
      result:=public.reordenar_paradas_rota(route_id,ARRAY[delivery_id,delivery_id],expected);
      PERFORM pg_temp.check_result(result->>'sucesso'='false','duplicate or missing stop rejected');
      result:=public.reordenar_paradas_rota(route_id,reordered,expected,'{"latitude":-27.5,"longitude":-48.5,"retornar_ao_inicio":true,"metodo":"circuito_2opt"}');
      PERFORM pg_temp.check_result((SELECT configuracao_navegacao->>'metodo'='circuito_2opt' FROM public.rotas_planejadas WHERE id=route_id),'driver origin persisted with route order');
      PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT ordem_na_rota=1 FROM public.entregas WHERE id=extra_id),'assigned driver persists new order');
      result:=public.reordenar_paradas_rota(route_id,expected,expected);
      PERFORM pg_temp.check_result(result->>'codigo'='ORDEM_DESATUALIZADA','stale reorder cannot overwrite current order');
      PERFORM pg_temp.check_result((SELECT ordem_na_rota=3 FROM public.entregas WHERE id=done_id),'completed stop position preserved');
      PERFORM pg_temp.check_result((SELECT ordem_paradas_json->0->>'id'=extra_id::text FROM public.rotas_planejadas WHERE id=route_id),'route snapshot agrees with delivery order');
      PERFORM pg_temp.check_result(NOT has_function_privilege('anon','public.reordenar_paradas_rota(uuid,uuid[],uuid[],jsonb)','EXECUTE'),'anonymous reorder blocked');
      result:=public.reordenar_paradas_rota(route_id,reordered,reordered,'{"latitude":-27.5,"longitude":-48.5,"retornar_ao_inicio":true,"metodo":"circuito_2opt","metricas":{"fonte":"mapbox_directions_restante","distancia_km":32.5,"tempo_minutos":130}}');
      PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT metricas_fonte='mapbox_directions_restante' AND distancia_otimizada_km=32.5 AND metricas_atualizadas_em IS NOT NULL FROM public.rotas_planejadas WHERE id=route_id),'reorder persists new verified road metrics atomically');
      result:=public.reordenar_paradas_rota(route_id,reordered,reordered);
      PERFORM pg_temp.check_result((SELECT metricas_fonte IS NULL AND metricas_atualizadas_em IS NULL FROM public.rotas_planejadas WHERE id=route_id),'reorder without calculation invalidates old estimates');
      UPDATE public.entregas SET status='entregue' WHERE id=extra_id;
    END;
    UPDATE public.empresa_membros SET status='suspenso' WHERE user_id=driver_a AND empresa_id=company_a;
    result:=public.registrar_conclusao_entrega(delivery_id,true);
    PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','suspensão impede baixa de entrega');
    UPDATE public.empresa_membros SET status='aprovado' WHERE user_id=driver_a AND empresa_id=company_a;
    result:=public.registrar_conclusao_entrega(delivery_id,true);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'motorista autorizado registra entrega');
    DECLARE
      failure_id uuid; hist_before integer; count_before integer; mean_before numeric;
    BEGIN
      SELECT count(*) INTO hist_before FROM public.historico_atendimentos WHERE entrega_id=delivery_id;
      SELECT total_entregas_realizadas,tempo_medio_minutos INTO count_before,mean_before FROM public.clientes_enderecos WHERE id=addr_id;
      PERFORM set_config('role','authenticated',true);
      result:=public.registrar_conclusao_entrega(delivery_id,true);
      PERFORM set_config('role','postgres',true);
      PERFORM pg_temp.check_result(result->>'codigo'='ENTREGA_JA_REGISTRADA' AND (SELECT count(*)=hist_before FROM public.historico_atendimentos WHERE entrega_id=delivery_id),'authenticated retry does not duplicate history');
      PERFORM pg_temp.check_result((SELECT total_entregas_realizadas=count_before AND tempo_medio_minutos=mean_before FROM public.clientes_enderecos WHERE id=addr_id),'retry preserves count and mean');
      result:=public.registrar_conclusao_entrega(delivery_id,false,'ausente');
      PERFORM pg_temp.check_result(result->>'codigo'='TRANSICAO_INVALIDA','conflicting completion outcome rejected');
      INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status)
      VALUES(company_a,'COMPLETION-FAILURE',addr_id,'Failure','c1000000-0000-0000-0000-000000000001',route_id,'em_transito') RETURNING id INTO failure_id;
      result:=public.registrar_conclusao_entrega(failure_id,false,'  ');
      PERFORM pg_temp.check_result(result->>'codigo'='MOTIVO_OBRIGATORIO','blank failure reason rejected');
      result:=public.registrar_conclusao_entrega(failure_id,false,'ausente',0,0,now(),now()-interval '1 minute');
      PERFORM pg_temp.check_result(result->>'codigo'='HORARIO_INVALIDO','reversed arrival and completion rejected');
      PERFORM set_config('role','authenticated',true);
      result:=public.registrar_conclusao_entrega(failure_id,false,'Cliente ausente',0,0,now()-interval '5 minutes',now());
      PERFORM set_config('role','postgres',true);
      PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT status='tentativa_falha' FROM public.entregas WHERE id=failure_id),'authenticated driver records failed attempt');
      PERFORM pg_temp.check_result((SELECT count(*)=1 AND bool_and(motivo_falha='Cliente ausente' AND NOT sucesso) FROM public.historico_atendimentos WHERE entrega_id=failure_id),'failure stores written reason exactly once');
    END;
    DECLARE
      proof_id uuid; t timestamptz:=now()-interval '95 seconds'; photo text; receipt jsonb; place text;
    BEGIN
      INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status)
      VALUES(company_a,'RECEIPT-TEST',addr_id,'Receipt','c1000000-0000-0000-0000-000000000001',route_id,'em_transito') RETURNING id INTO proof_id;
      result:=public.iniciar_atendimento_entrega(proof_id,t);
      PERFORM pg_temp.check_result(result->>'sucesso'='true','explicit arrival persisted');
      result:=public.iniciar_atendimento_entrega(proof_id,now());
      PERFORM pg_temp.check_result((result->>'chegada_em')::timestamptz=t,'arrival retry never resets timer');
      result:=public.concluir_atendimento_entrega(proof_id,true,t,now(),'{}');
      PERFORM pg_temp.check_result(result->>'sucesso'='false' AND (SELECT status='em_transito' FROM public.entregas WHERE id=proof_id),'receiver required before success');
      photo:=company_a::text||'/'||driver_a::text||'/'||proof_id::text||'/photo.jpg';
      receipt:=jsonb_build_object('recebedor_tipo','zelador','recebedor_nome','Pessoa de teste','foto_path',photo);
      result:=public.concluir_atendimento_entrega(proof_id,true,t,now(),receipt);
      PERFORM pg_temp.check_result(result->>'sucesso'='false','missing photo object rejected');
      INSERT INTO storage.objects(bucket_id,name) VALUES('entregas-comprovantes',photo);
      PERFORM set_config('role','authenticated',true);
      result:=public.concluir_atendimento_entrega(proof_id,true,t,now(),receipt);
      PERFORM set_config('role','postgres',true);
      PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT duracao_segundos=95 AND recebedor_tipo='zelador' AND foto_path=photo FROM public.entrega_comprovantes WHERE entrega_id=proof_id),'receipt and exact elapsed seconds committed');
      DECLARE locker_id uuid; BEGIN
        INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status)
        VALUES(company_a,'LOCKER-TEST',addr_id,'Locker','c1000000-0000-0000-0000-000000000001',route_id,'em_transito') RETURNING id INTO locker_id;
        photo:=company_a::text||'/'||driver_a::text||'/'||locker_id::text||'/photo.jpg';
        INSERT INTO storage.objects(bucket_id,name) VALUES('entregas-comprovantes',photo);
        FOREACH place IN ARRAY ARRAY['locker','correio'] LOOP
          result:=public.concluir_atendimento_entrega(locker_id,true,t,now(),jsonb_build_object('recebedor_tipo',place));
          PERFORM pg_temp.check_result(result->>'sucesso'='false' AND (SELECT status='em_transito' FROM public.entregas WHERE id=locker_id),place||' without photo rejected');
        END LOOP;
        result:=public.concluir_atendimento_entrega(locker_id,true,t,now(),jsonb_build_object('recebedor_tipo','locker','foto_path',photo));
        PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT recebedor_tipo='locker' AND recebedor_nome IS NULL AND assinatura_path IS NULL FROM public.entrega_comprovantes WHERE entrega_id=locker_id),'locker with photo and no signature committed');
      END;
      DECLARE ata_id uuid; BEGIN
        INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status)
        VALUES(company_a,'ATA-TEST',addr_id,'Ata','c1000000-0000-0000-0000-000000000001',route_id,'em_transito') RETURNING id INTO ata_id;
        FOREACH place IN ARRAY ARRAY['ata_registrada','leitura_concluida'] LOOP
          result:=public.concluir_atendimento_entrega(ata_id,true,t,now(),jsonb_build_object('recebedor_tipo',place));
          PERFORM pg_temp.check_result(result->>'sucesso'='false' AND (SELECT status='em_transito' FROM public.entregas WHERE id=ata_id),place||' rejected for a delivery');
        END LOOP;
        UPDATE public.entregas SET tipo_tarefa='outros',descricao_outro='Registro de Ata' WHERE id=ata_id;
        result:=public.concluir_atendimento_entrega(ata_id,true,t,now(),jsonb_build_object('recebedor_tipo','ata_registrada'));
        PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT recebedor_tipo='ata_registrada' AND recebedor_nome IS NULL FROM public.entrega_comprovantes WHERE entrega_id=ata_id),'minutes result committed without receiver');
        -- Três atas juntas em 30 minutos: 10 minutos para cada uma, sem alterar chegada e conclusão.
        DECLARE fim timestamptz:=now(); ini timestamptz:=now()-interval '30 minutes'; junta uuid; BEGIN
          FOR i IN 1..3 LOOP
            INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status,tipo_tarefa,descricao_outro)
            VALUES(company_a,'ATA-JUNTA-'||i,addr_id,'Ata '||i,'c1000000-0000-0000-0000-000000000001',route_id,'em_transito','outros','Registro de Ata') RETURNING id INTO junta;
            result:=public.concluir_atendimento_entrega(junta,i<3,ini,fim,'{"recebedor_tipo":"ata_registrada","atendimentos_juntos":3}',CASE WHEN i=3 THEN 'Exigência do cartório' END);
            PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT duracao_segundos=600 AND chegada_em=ini AND concluida_em=fim FROM public.entrega_comprovantes WHERE entrega_id=junta)
              AND (SELECT tempo_total_minutos=10 FROM public.historico_atendimentos WHERE entrega_id=junta),'joint minutes share the time');
          END LOOP;
          INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status,tipo_tarefa)
          VALUES(company_a,'ATA-JUNTA-X',addr_id,'Ata X','c1000000-0000-0000-0000-000000000001',route_id,'em_transito','outros') RETURNING id INTO junta;
          result:=public.concluir_atendimento_entrega(junta,true,ini,fim,'{"recebedor_tipo":"ata_registrada","atendimentos_juntos":"abc"}');
          PERFORM pg_temp.check_result((SELECT duracao_segundos=1800 FROM public.entrega_comprovantes WHERE entrega_id=junta),'invalid joint count is ignored');
        END;
      END;
      result:=public.concluir_atendimento_entrega(proof_id,true,t,now(),jsonb_build_object('recebedor_tipo','vizinho'));
      PERFORM pg_temp.check_result(result->>'codigo'='ENTREGA_JA_REGISTRADA' AND (SELECT count(*)=1 FROM public.historico_atendimentos WHERE entrega_id=proof_id) AND (SELECT recebedor_tipo='zelador' FROM public.entrega_comprovantes WHERE entrega_id=proof_id),'receipt retry is immutable and idempotent');
      -- Encerrada antes, sem comprovante: o registro do motorista é vinculado uma única vez.
      DECLARE closed_id uuid; refused boolean:=false; BEGIN
        INSERT INTO public.entregas(empresa_id,codigo_rastreio,cliente_endereco_id,destinatario_nome,motorista_id,rota_id,status)
        VALUES(company_a,'CLOSED-TEST',addr_id,'Closed','c1000000-0000-0000-0000-000000000001',route_id,'em_transito') RETURNING id INTO closed_id;
        PERFORM public.registrar_conclusao_entrega(closed_id,true);
        photo:=company_a::text||'/'||driver_a::text||'/'||closed_id::text||'/photo.jpg';
        receipt:=jsonb_build_object('recebedor_tipo','porteiro','recebedor_nome','Ana','foto_path',photo);
        PERFORM set_config('role','authenticated',true);
        INSERT INTO storage.objects(bucket_id,name) VALUES('entregas-comprovantes',photo);
        result:=public.concluir_atendimento_entrega(closed_id,false,t,now(),'{}','ausente');
        PERFORM set_config('role','postgres',true);
        PERFORM pg_temp.check_result(result->>'sucesso'='false' AND NOT EXISTS(SELECT 1 FROM public.entrega_comprovantes WHERE entrega_id=closed_id),'different outcome never attaches a receipt to a closed stop');
        PERFORM set_config('role','authenticated',true);
        result:=public.concluir_atendimento_entrega(closed_id,true,t,now(),receipt);
        PERFORM set_config('role','postgres',true);
        PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT foto_path=photo AND recebedor_nome='Ana' AND chegada_em=t AND registrado_por=driver_a FROM public.entrega_comprovantes WHERE entrega_id=closed_id),'receipt sent after the stop was closed is kept');
        PERFORM pg_temp.check_result((SELECT count(*)=1 FROM public.historico_atendimentos WHERE entrega_id=closed_id),'attaching a receipt does not duplicate history');
        PERFORM set_config('role','authenticated',true);
        result:=public.concluir_atendimento_entrega(closed_id,true,t,now(),receipt||'{"recebedor_nome":"Outra"}');
        BEGIN INSERT INTO storage.objects(bucket_id,name) VALUES('entregas-comprovantes',photo||'.2');
        EXCEPTION WHEN insufficient_privilege THEN refused:=true; END;
        PERFORM set_config('role','postgres',true);
        PERFORM pg_temp.check_result(result->>'sucesso'='true' AND refused AND (SELECT recebedor_nome='Ana' FROM public.entrega_comprovantes WHERE entrega_id=closed_id),'an attached receipt is immutable and closes the upload');
      END;
      PERFORM set_config('request.jwt.claim.sub',admin_b::text,true);
      result:=public.iniciar_atendimento_entrega(proof_id,t);
      PERFORM pg_temp.check_result(result->>'sucesso'='false','foreign company cannot start attendance');
      PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    END;
    result:=public.atualizar_meu_nome_motorista('Condutor A atualizado');
    PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT nome='Condutor A atualizado' FROM public.motoristas WHERE user_id=driver_a),'driver changes only own display name');
    result:=public.atualizar_meu_nome_motorista(' ');
    PERFORM pg_temp.check_result(result->>'sucesso'='false','blank display name rejected');
    PERFORM set_config('request.jwt.claim.sub',admin_b::text,true);
    result:=public.atualizar_meu_nome_motorista('Forbidden');
    PERFORM pg_temp.check_result(result->>'sucesso'='false','manager cannot impersonate driver name update');
    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    result:=public.atualizar_localizacao_motorista(route_id,-27.6,-48.5,3.5);
    PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (SELECT latitude_atual=-27.6 FROM public.motoristas WHERE id='c1000000-0000-0000-0000-000000000001'),'assigned driver publishes route GPS');
    result:=public.atualizar_localizacao_motorista(route_id,-27.6,-48.5,2);
    PERFORM pg_temp.check_result((SELECT distancia_registrada_km=3.5 FROM public.rotas_planejadas WHERE id=route_id),'GPS distance never decreases on retry');
    result:=public.atualizar_localizacao_motorista(route_id,91,-48.5,4);
    PERFORM pg_temp.check_result(result->>'sucesso'='false','invalid GPS rejected');
    PERFORM set_config('request.jwt.claim.sub',admin_b::text,true);
    result:=public.atualizar_localizacao_motorista(route_id,-27.6,-48.5,100);
    PERFORM pg_temp.check_result(result->>'sucesso'='false','foreign user cannot publish driver GPS');
    PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
    PERFORM pg_temp.check_result(NOT has_function_privilege('anon','public.atualizar_localizacao_motorista(uuid,double precision,double precision,numeric)','EXECUTE'),'anonymous GPS API revoked');
    result:=public.concluir_rota(route_id);
    PERFORM pg_temp.check_result((result->>'sucesso')::boolean,'motorista autorizado conclui rota atendida');

    DECLARE
      live uuid:=gen_random_uuid(); finished uuid:=gen_random_uuid(); attending uuid:=gen_random_uuid(); later uuid:=gen_random_uuid(); added uuid;
      original_done jsonb; payload jsonb; plan jsonb; mixed jsonb; before_state jsonb; route_total int; arrival timestamptz:=now()-interval '2 minutes';
    BEGIN
      INSERT INTO public.rotas_planejadas(id,empresa_id,motorista_id,idempotency_key,status,distancia_original_km,tempo_original_minutos,distancia_otimizada_km,tempo_otimizado_minutos,percentual_economia_km,percentual_economia_tempo,configuracao_navegacao,ordem_paradas_json)
      VALUES(live,company_a,'c1000000-0000-0000-0000-000000000001','COLLECTION-LIVE','em_execucao',20,40,20,40,0,0,'{"latitude":-27.4,"longitude":-48.4,"retornar_ao_inicio":true}','[]');
      INSERT INTO public.entregas(id,empresa_id,rota_id,motorista_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,status,ordem_na_rota,chegada_em) VALUES
       (finished,company_a,live,'c1000000-0000-0000-0000-000000000001',addr_id,'COLLECTION-DONE','Done','entregue',1,now()-interval '1 hour'),
       (attending,company_a,live,'c1000000-0000-0000-0000-000000000001',addr_id,'COLLECTION-ATTENDING','Attending','em_transito',2,arrival),
       (later,company_a,live,'c1000000-0000-0000-0000-000000000001',addr_id,'COLLECTION-LATER','Later','atribuida',3,NULL);
      SELECT to_jsonb(e) INTO original_done FROM public.entregas e WHERE id=finished;
      payload:=jsonb_build_object('empresa_id',company_a,'motorista_id','c1000000-0000-0000-0000-000000000001','idempotency_key','COLLECTION-REQ','paradas',jsonb_build_array(jsonb_build_object('cliente_endereco_id',addr_id,'codigo_rastreio','COLLECTION-NEW','destinatario_nome','New pickup','tipo_tarefa','coleta')));
      SELECT jsonb_build_object('rota_id',live,'origem',jsonb_build_object('lat',-27.5,'lng',-48.5),'snapshot',jsonb_agg(jsonb_build_object('id',id,'status',status,'ordem_na_rota',ordem_na_rota,'chegada_em',chegada_em)),'ordem',jsonb_build_array(attending,'nova:0',later),'metricas',jsonb_build_object('fonte','mapbox_directions_restante','distancia_km',7,'tempo_minutos',20)) INTO plan FROM public.entregas WHERE rota_id=live;
      PERFORM set_config('request.jwt.claim.sub',driver_a::text,true);
      result:=public.enviar_servicos_motorista(payload,plan);
      PERFORM pg_temp.check_result(result->>'codigo'='ACESSO_NEGADO','driver cannot dispatch new services');
      PERFORM set_config('request.jwt.claim.sub',admin_a::text,true);
      result:=public.enviar_servicos_motorista(payload,NULL);
      PERFORM pg_temp.check_result(result->>'codigo'='PLANO_COLETAS_NECESSARIO' AND (SELECT count(*)=3 FROM public.entregas WHERE rota_id=live),'preflight requests insertion plan without creating tasks');
      UPDATE public.motoristas SET localizacao_atualizada_em=now()-interval '10 minutes',latitude_atual=-27.5,longitude_atual=-48.5 WHERE id='c1000000-0000-0000-0000-000000000001';
      result:=public.enviar_servicos_motorista(payload,plan);
      PERFORM pg_temp.check_result(result->>'sucesso'='false' AND (SELECT count(*)=3 FROM public.entregas WHERE rota_id=live),'stale GPS cannot insert or create another route');
      UPDATE public.motoristas SET localizacao_atualizada_em=now() WHERE id='c1000000-0000-0000-0000-000000000001';
      result:=public.enviar_servicos_motorista(payload,jsonb_set(plan,'{ordem}',jsonb_build_array('nova:0',attending,later)));
      PERFORM pg_temp.check_result(result->>'sucesso'='false','ongoing attendance cannot be displaced');
      SELECT count(*) INTO route_total FROM public.rotas_planejadas;
      result:=public.enviar_servicos_motorista(payload,plan);
      PERFORM pg_temp.check_result(result->>'sucesso'='true' AND (result->>'coletas_adicionadas')::int=1 AND (SELECT count(*)=route_total FROM public.rotas_planejadas),'collection joins existing active route without new route');
      SELECT id INTO added FROM public.entregas WHERE codigo_rastreio='COLLECTION-NEW';
      PERFORM pg_temp.check_result((SELECT ordem_na_rota=3 AND tipo_tarefa='coleta' AND rota_id=live FROM public.entregas WHERE id=added) AND (SELECT ordem_na_rota=4 FROM public.entregas WHERE id=later),'collection inserted between pending services');
      PERFORM pg_temp.check_result((SELECT to_jsonb(e)=original_done FROM public.entregas e WHERE id=finished) AND (SELECT chegada_em=arrival AND ordem_na_rota=2 FROM public.entregas WHERE id=attending),'completed task and attendance timer preserved byte for byte');
      PERFORM pg_temp.check_result((SELECT configuracao_navegacao->>'latitude'='-27.4' AND configuracao_navegacao->>'retornar_ao_inicio'='true' AND metricas_fonte='mapbox_directions_restante' AND distancia_otimizada_km=7 FROM public.rotas_planejadas WHERE id=live),'circuit origin retained and remaining road metrics updated');
      result:=public.enviar_servicos_motorista(payload,plan);
      PERFORM pg_temp.check_result(result->>'idempotente'='true' AND (SELECT count(*)=4 FROM public.entregas WHERE rota_id=live),'retry after stale snapshot never duplicates collection');
      result:=public.enviar_servicos_motorista(jsonb_set(payload,'{paradas,0,codigo_rastreio}','"DIFFERENT"'),plan);
      PERFORM pg_temp.check_result(result->>'codigo'='CONFLITO_IDEMPOTENCIA','same request key rejects changed services');
      result:=public.enviar_servicos_motorista(jsonb_set(payload,'{idempotency_key}','"COLLECTION-STALE"'),plan);
      PERFORM pg_temp.check_result(result->>'codigo'='PLANO_DESATUALIZADO','concurrent route change rejects stale plan atomically');
      SELECT jsonb_set(plan,'{snapshot}',jsonb_agg(jsonb_build_object('id',id,'status',status,'ordem_na_rota',ordem_na_rota,'chegada_em',chegada_em))) INTO plan FROM public.entregas WHERE rota_id=live;
      plan:=jsonb_set(plan,'{ordem}',jsonb_build_array(attending,added,'nova:0',later))||jsonb_build_object('metricas_nova_rota',jsonb_build_object('metricas_fonte','mapbox_directions_planejamento','distancia_original_km',4,'distancia_otimizada_km',4,'tempo_original_minutos',10,'tempo_otimizado_minutos',10));
      mixed:=jsonb_set(payload,'{idempotency_key}','"COLLECTION-MIXED"');
      mixed:=jsonb_set(mixed,'{paradas}',jsonb_build_array(jsonb_build_object('cliente_endereco_id',addr_id,'codigo_rastreio','MIXED-COLLECTION','destinatario_nome','Pickup','tipo_tarefa','coleta'),jsonb_build_object('cliente_endereco_id',gen_random_uuid(),'codigo_rastreio','MIXED-DELIVERY','destinatario_nome','Delivery','tipo_tarefa','entrega')));
      SELECT jsonb_agg(to_jsonb(e) ORDER BY id) INTO before_state FROM public.entregas e WHERE rota_id=live;
      result:=public.enviar_servicos_motorista(mixed,plan);
      PERFORM pg_temp.check_result(result->>'sucesso'='false' AND (SELECT jsonb_agg(to_jsonb(e) ORDER BY id)=before_state FROM public.entregas e WHERE rota_id=live) AND NOT EXISTS(SELECT 1 FROM public.operacoes_envio_motorista WHERE chave='COLLECTION-MIXED'),'failed new delivery rolls back inserted collection and every reordered stop');
      mixed:=jsonb_set(mixed,'{paradas,1,cliente_endereco_id}',to_jsonb(addr_id));
      result:=public.enviar_servicos_motorista(mixed,plan);
      IF result->>'sucesso' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Mixed dispatch: %',result; END IF;
      PERFORM pg_temp.check_result(result->>'sucesso'='true' AND result->>'nova_rota_id' IS NOT NULL AND (SELECT rota_id=live FROM public.entregas WHERE codigo_rastreio='MIXED-COLLECTION') AND (SELECT rota_id<>live AND ordem_na_rota=1 FROM public.entregas WHERE codigo_rastreio='MIXED-DELIVERY'),'mixed dispatch separates collection into active route and delivery into new route');
      PERFORM pg_temp.check_result(NOT has_function_privilege('anon','public.enviar_servicos_motorista(jsonb,jsonb)','EXECUTE') AND NOT has_table_privilege('authenticated','public.operacoes_envio_motorista','INSERT'),'anonymous RPC and direct journal writes blocked');
    END;
END $tests$;
SELECT count(*)::int AS passed, array_agg(name ORDER BY name) AS cases FROM regression_results;
ROLLBACK;