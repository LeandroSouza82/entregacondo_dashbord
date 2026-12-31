-- Passar pedidos para outro motorista: tudo ou nada, sem perder dados, com um aviso só para quem perdeu.
BEGIN;
DO $$
DECLARE company uuid:='11111111-1111-1111-1111-111111111111'; a uuid:='c1000000-0000-0000-0000-000000000001'; b uuid:='c1000000-0000-0000-0000-0000000000b2';
 gestor text:='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; ma text:='cccccccc-cccc-cccc-cccc-cccccccccccc'; addr uuid; rt uuid; ids uuid[]:='{}'; i int; novo uuid; r jsonb; antes int; alvo record;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',gestor,true);
 UPDATE public.rotas_planejadas SET status='concluida' WHERE motorista_id=a AND status IN ('planejada','em_execucao');
 INSERT INTO public.motoristas(id,empresa_id,nome,telefone,veiculo_modelo,veiculo_placa,ativo) VALUES(b,company,'Condutor C','000000000','Gol','ABC1D25',true);
 INSERT INTO public.clientes_enderecos(empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude)
 VALUES(company,'Passar','Rua P','1','Centro','Palhoça','88000000',-27.6,-48.6) RETURNING id INTO addr;
 INSERT INTO public.rotas_planejadas(empresa_id,motorista_id,status,idempotency_key,distancia_original_km,tempo_original_minutos,distancia_otimizada_km,tempo_otimizado_minutos,percentual_economia_km,percentual_economia_tempo,ordem_paradas_json) VALUES(company,a,'planejada','passar-1',10,20,10,20,0,0,'[]') RETURNING id INTO rt;
 -- 1 e 2 aceitas sem pacote; 3 com pacote; 4 no local; 5 só ofertada; 6 coleta; 7 entrega ligada à 6
 FOR i IN 1..7 LOOP
  INSERT INTO public.entregas(empresa_id,motorista_id,rota_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,status,tipo_tarefa,ordem_na_rota,observacoes_gestor,prioridade,coleta_origem_id,janela_data,janela_inicio,janela_fim,chegada_em)
  VALUES(company,a,rt,addr,'PASSAR-'||i,'Cliente '||i,'atribuida',CASE i WHEN 6 THEN 'coleta' ELSE 'entrega' END,i,'Obs '||i,'alta',CASE i WHEN 7 THEN ids[6] END,
   CASE i WHEN 1 THEN current_date+1 END,CASE i WHEN 1 THEN time '14:00' END,CASE i WHEN 1 THEN time '16:00' END,CASE i WHEN 4 THEN now() END) RETURNING id INTO novo; ids:=ids||novo;
 END LOOP;
 INSERT INTO public.pedidos_fluxo(entrega_id,empresa_id,motorista_id,lote_id,etapa)
 SELECT ids[g],company,a,rt,CASE WHEN g<=2 THEN 'aguardando_retirada' WHEN g=5 THEN 'ofertado' ELSE 'liberado' END FROM generate_series(1,7) g;
 UPDATE public.push_dispositivos SET ativo=false;
 INSERT INTO public.push_dispositivos(id,user_id,empresa_id,token) VALUES('99999999-0000-0000-0000-000000000031',ma::uuid,company,'token-de-teste-passar-pedidos');
 DELETE FROM public.push_envios;
 SELECT count(*) INTO antes FROM public.entregas;

 FOR alvo IN SELECT * FROM (VALUES
   (ma,ids[1:2],b,'Sem permissão'),('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',ids[1:2],b,'Sem permissão'),
   (gestor,ids[1:2],a,'já é deste motorista'),(gestor,ids[1:2],'f1000000-0000-0000-0000-000000000001'::uuid,'não está ativo'),
   (gestor,ARRAY[ids[1],ids[4]],b,'já chegou'),(gestor,ids[7:7],b,'depende de uma coleta'),(gestor,ids[6:6],b,'depende de uma coleta'),
   (gestor,ARRAY[ids[1],gen_random_uuid()],b,'Sem permissão'),(gestor,'{}'::uuid[],b,'Escolha')) x(quem,quais,para,erro) LOOP
  PERFORM set_config('request.jwt.claim.sub',alvo.quem,true);
  BEGIN PERFORM public.passar_pedidos_para_motorista(alvo.quais,alvo.para); RAISE EXCEPTION 'FURO %',alvo.erro;
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%'||alvo.erro||'%' OR SQLERRM LIKE 'FURO%' THEN RAISE; END IF; END;
 END LOOP;
 IF (SELECT count(*) FROM public.entregas)<>antes OR EXISTS(SELECT 1 FROM public.entregas WHERE id=ANY(ids) AND (status<>'atribuida' OR rota_id<>rt)) OR EXISTS(SELECT 1 FROM public.push_envios) THEN RAISE EXCEPTION 'recusa deixou rastro'; END IF;

 PERFORM set_config('request.jwt.claim.sub',gestor,true);
 INSERT INTO ec_private.assinaturas_empresas(empresa_id) VALUES(company);
 INSERT INTO ec_private.uso_plano(empresa_id,mes,atendimentos) VALUES(company,date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date,1000);
 r:=public.passar_pedidos_para_motorista(ids[1:2]||ids[2:2],b);
 IF (r->>'quantidade')::int<>2 THEN RAISE EXCEPTION 'quantidade: %',r; END IF;
 IF (SELECT count(*) FROM public.entregas e JOIN public.pedidos_fluxo f ON f.entrega_id=e.id AND f.etapa='ofertado' AND f.motorista_id=b JOIN public.ocorrencias_resolvidas o ON o.nova_entrega_id=e.id AND o.entrega_id=ANY(ids[1:2])
   WHERE e.motorista_id=b AND e.status='atribuida' AND e.prioridade='alta' AND e.observacoes_gestor LIKE 'Obs %' AND e.cliente_endereco_id=addr)<>2 THEN RAISE EXCEPTION 'pedido novo incompleto'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.entregas WHERE motorista_id=b AND destinatario_nome='Cliente 1' AND janela_data=current_date+1 AND janela_inicio='14:00' AND janela_fim='16:00') THEN RAISE EXCEPTION 'perdeu o horário combinado'; END IF;
 IF EXISTS(SELECT 1 FROM public.entregas WHERE id=ANY(ids[1:2]) AND (status<>'cancelada' OR rota_id IS NOT NULL)) THEN RAISE EXCEPTION 'continuou com o primeiro'; END IF;
 IF (SELECT atendimentos FROM ec_private.uso_plano WHERE empresa_id=company)<>1000 THEN RAISE EXCEPTION 'passar gastou o limite'; END IF;
 -- Dois pedidos, um aviso. Um terceiro, com pacote, entra no mesmo aviso e muda o texto.
 IF (SELECT array_agg(tipo||quantidade) FROM public.push_envios WHERE user_id=ma::uuid) IS DISTINCT FROM ARRAY['pedido_cancelado2'] THEN RAISE EXCEPTION 'aviso não juntou'; END IF;
 PERFORM public.passar_pedidos_para_motorista(ids[3:3],b);
 IF (SELECT array_agg(tipo||quantidade) FROM public.push_envios WHERE user_id=ma::uuid) IS DISTINCT FROM ARRAY['cancelado_com_pacote3'] THEN RAISE EXCEPTION 'aviso do pacote'; END IF;
 IF EXISTS(SELECT 1 FROM public.reivindicar_push_envios(25)) THEN RAISE EXCEPTION 'saiu antes da hora'; END IF;
 -- Já enviado: o próximo cancelamento é outro aviso. Oferta não aceita não avisa.
 UPDATE public.push_envios SET status='aceito_fcm';
 PERFORM public.passar_pedidos_para_motorista(ids[5:5],b);
 IF EXISTS(SELECT 1 FROM public.push_envios WHERE status='pendente' AND user_id=ma::uuid) THEN RAISE EXCEPTION 'avisou oferta não aceita'; END IF;
 -- Coleta e entrega ligadas vão juntas e continuam ligadas; o pacote ainda não estava com ele.
 PERFORM public.passar_pedidos_para_motorista(ids[6:7],b);
 IF NOT EXISTS(SELECT 1 FROM public.entregas e JOIN public.entregas c ON c.id=e.coleta_origem_id WHERE e.motorista_id=b AND c.motorista_id=b AND e.destinatario_nome='Cliente 7' AND c.destinatario_nome='Cliente 6' AND c.ordem_na_rota<e.ordem_na_rota) THEN RAISE EXCEPTION 'desligou a coleta'; END IF;
 IF (SELECT array_agg(tipo||quantidade) FROM public.push_envios WHERE status='pendente' AND user_id=ma::uuid) IS DISTINCT FROM ARRAY['pedido_cancelado2'] THEN RAISE EXCEPTION 'aviso da coleta'; END IF;
 BEGIN PERFORM public.passar_pedidos_para_motorista(ids[1:1],b); RAISE EXCEPTION 'FURO repetiu';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%Atualize a lista%' THEN RAISE; END IF; END;
 IF has_function_privilege('anon','public.passar_pedidos_para_motorista(uuid[],uuid)','EXECUTE') THEN RAISE EXCEPTION 'anon passa pedidos'; END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
