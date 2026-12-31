-- Pix do plano: um mês por pagamento aprovado, sem somar duas vezes, sem mexer no que é do cartão.
BEGIN;
DO $$
DECLARE e uuid:='af000000-0000-0000-0000-000000000001'; u uuid:='af000000-0000-0000-0000-000000000002'; fora uuid:='af000000-0000-0000-0000-000000000003'; c uuid; r jsonb; x uuid; y uuid; base timestamptz; n int; caso record;
 img text:=repeat('A',200); qr text:='00020126580014br.gov.bcb.pix0136teste';
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at) VALUES(u,'pix@example.test',now()),(fora,'fora@example.test',now());
 INSERT INTO public.empresas(id,nome,codigo_convite) VALUES(e,'Pix','PIX-1');
 INSERT INTO public.empresa_membros(empresa_id,user_id,papel,status) VALUES(e,u,'admin','aprovado');
 INSERT INTO ec_private.assinaturas_empresas(empresa_id,titular_id,teste_inicio,teste_fim) VALUES(e,u,now()-interval '20 days',now()+interval '10 days');
 PERFORM set_config('request.jwt.claim.sub',fora::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true);
 BEGIN PERFORM public.preparar_pix_assinatura(e); RAISE EXCEPTION 'FURO outra pessoa gerou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 r:=public.preparar_pix_assinatura(e); x:=(r->>'id')::uuid;
 IF r->>'pagamento_id' IS NOT NULL OR (r->>'valor')::numeric<>149.90 OR r->>'email'<>'pix@example.test' OR (public.preparar_pix_assinatura(e)->>'id')::uuid<>x THEN RAISE EXCEPTION 'preparo: %',r; END IF;
 BEGIN PERFORM public.registrar_pix_assinatura(x,'1','approved',149.90,'BRL',now(),now(),'production'); RAISE EXCEPTION 'FURO navegador liberou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 IF NOT public.vincular_pix_assinatura(x,'901',qr,img,now()+interval '24 hours') OR public.vincular_pix_assinatura(x,'902',qr,img,now()+interval '24 hours') THEN RAISE EXCEPTION 'vínculo'; END IF;
 r:=public.preparar_pix_assinatura(e); IF r->>'qr'<>qr OR (r->>'id')::uuid<>x THEN RAISE EXCEPTION 'não reaproveitou o código aberto'; END IF;
 IF public.consultar_pix_assinatura(e,x)->>'pagamento_id'<>'901' OR public.consultar_pix_assinatura(e,gen_random_uuid()) IS NOT NULL OR public.obter_contexto_pagamento_assinatura('901')->>'pix_id'<>x::text THEN RAISE EXCEPTION 'consulta'; END IF;
 -- Pendente não libera; valor, moeda, ambiente e pagamento errados são recusados.
 PERFORM public.registrar_pix_assinatura(x,'901','pending',149.90,'BRL',NULL,now()-interval '1 minute','production');
 IF (SELECT pago_ate FROM ec_private.assinaturas_empresas WHERE empresa_id=e) IS NOT NULL THEN RAISE EXCEPTION 'pendente liberou'; END IF;
 FOR caso IN SELECT * FROM (VALUES('901',1.00,'BRL','production'),('901',149.90,'USD','production'),('901',149.90,'BRL','test'),('999',149.90,'BRL','production')) v(pg,valor,moeda,amb) LOOP
  BEGIN PERFORM public.registrar_pix_assinatura(x,caso.pg,'approved',caso.valor,caso.moeda,now(),now(),caso.amb); RAISE EXCEPTION 'FURO %',caso;
  EXCEPTION WHEN invalid_parameter_value OR insufficient_privilege THEN NULL; END; END LOOP;
 -- Pago durante o teste: mantém os 10 dias grátis e soma um mês. Aviso repetido ou atrasado não muda.
 SELECT teste_fim INTO base FROM ec_private.assinaturas_empresas WHERE empresa_id=e;
 PERFORM public.registrar_pix_assinatura(x,'901','approved',149.90,'BRL',now(),now(),'production');
 PERFORM public.registrar_pix_assinatura(x,'901','approved',149.90,'BRL',now(),now()+interval '1 minute','production');
 PERFORM public.registrar_pix_assinatura(x,'901','pending',149.90,'BRL',NULL,now()-interval '1 hour','production');
 r:=public.obter_minha_assinatura(e);
 IF (r->>'pago_ate')::timestamptz<>base+interval '1 month' OR r->>'estado'<>'ativa' OR r->>'forma'<>'pix' OR (r->>'pix_liberado')::boolean OR (SELECT q.qr FROM ec_private.pix_assinatura q WHERE q.id=x) IS NOT NULL THEN RAISE EXCEPTION 'aprovado: %',r; END IF;
 BEGIN PERFORM public.preparar_pix_assinatura(e); RAISE EXCEPTION 'FURO pagou adiantado demais'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 -- Faltando 5 dias: pode pagar, e o mês novo soma no fim.
 UPDATE ec_private.assinaturas_empresas SET teste_inicio=now()-interval '60 days',teste_fim=now()-interval '30 days' WHERE empresa_id=e;
 UPDATE ec_private.pix_assinatura SET cobertura_ate=now()+interval '5 days' WHERE id=x; PERFORM ec_private.recalcular_acesso_pago(e);
 y:=(public.preparar_pix_assinatura(e)->>'id')::uuid; PERFORM public.vincular_pix_assinatura(y,'903',qr,img,now()+interval '24 hours');
 PERFORM public.registrar_pix_assinatura(y,'903','approved',149.90,'BRL',now(),now(),'production');
 IF (SELECT pago_ate FROM ec_private.assinaturas_empresas WHERE empresa_id=e)<>now()+interval '5 days'+interval '1 month' THEN RAISE EXCEPTION 'perdeu os dias que faltavam'; END IF;
 -- Devolvido: só aquele mês sai.
 PERFORM public.registrar_pix_assinatura(y,'903','refunded',149.90,'BRL',now(),now()+interval '1 minute','production');
 IF (SELECT pago_ate FROM ec_private.assinaturas_empresas WHERE empresa_id=e)<>now()+interval '5 days' THEN RAISE EXCEPTION 'devolução'; END IF;
 -- Venceu: 5 dias de tolerância e nada além disso.
 FOR caso IN SELECT * FROM (VALUES(interval '1 day','tolerancia',true),(interval '6 days','expirada',false)) v(atraso,estado,opera) LOOP
  UPDATE ec_private.pix_assinatura SET cobertura_ate=now()-caso.atraso WHERE id=x; PERFORM ec_private.recalcular_acesso_pago(e); r:=public.obter_minha_assinatura(e);
  IF r->>'estado'<>caso.estado OR (r->>'operacional')::boolean<>caso.opera OR r->>'forma'<>'pix' OR NOT (r->>'pix_liberado')::boolean THEN RAISE EXCEPTION 'vencido %: %',caso,r; END IF; END LOOP;
 -- Cartão ativo esconde o Pix; cartão recusado libera.
 INSERT INTO ec_private.checkouts_assinatura(empresa_id,preapproval_id,url,estado_provedor) VALUES(e,'sub-pix','https://www.mercadopago.com.br/x','authorized') RETURNING id INTO c;
 PERFORM public.registrar_pagamento_assinatura(c,'sub-pix','801','approved',149.90,'BRL',now(),now(),'production');
 UPDATE ec_private.pagamentos_assinatura SET cobertura_ate=now()+interval '2 days' WHERE pagamento_id='801'; PERFORM ec_private.recalcular_acesso_pago(e);
 r:=public.obter_minha_assinatura(e); IF r->>'forma'<>'cartao' OR (r->>'pix_liberado')::boolean THEN RAISE EXCEPTION 'cartão ativo: %',r; END IF;
 PERFORM public.registrar_pagamento_assinatura(c,'sub-pix','802','rejected',149.90,'BRL',NULL,now()+interval '1 minute','production');
 r:=public.obter_minha_assinatura(e); IF NOT (r->>'pix_liberado')::boolean THEN RAISE EXCEPTION 'cartão recusado sem saída: %',r; END IF;
 -- Pagar o Pix com cartão recusado mantém o que já estava pago; contestação no cartão suspende e o Pix não reabre.
 y:=(public.preparar_pix_assinatura(e)->>'id')::uuid; PERFORM public.vincular_pix_assinatura(y,'904',qr,img,now()+interval '24 hours');
 PERFORM public.registrar_pix_assinatura(y,'904','approved',149.90,'BRL',now(),now(),'production');
 IF (SELECT pago_ate FROM ec_private.assinaturas_empresas WHERE empresa_id=e)<>now()+interval '2 days'+interval '1 month' THEN RAISE EXCEPTION 'soma cartão e pix'; END IF;
 PERFORM public.registrar_pagamento_assinatura(c,'sub-pix','801','charged_back',149.90,'BRL',now(),now()+interval '2 minutes','production');
 IF NOT (SELECT suspensa FROM ec_private.assinaturas_empresas WHERE empresa_id=e) THEN RAISE EXCEPTION 'contestação'; END IF;
 BEGIN PERFORM public.preparar_pix_assinatura(e); RAISE EXCEPTION 'FURO suspensa pagou'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 -- Conferência automática.
 DELETE FROM ec_private.pix_assinatura WHERE id<>x;
 FOR caso IN SELECT * FROM (VALUES('pending',NULL::interval,interval '1 hour','production',1),('pending',interval '10 minutes',interval '1 hour','production',0),('pending',interval '2 hours',interval '4 days','production',0),
   ('approved',interval '2 hours',interval '1 day','production',0),('approved',interval '24 hours',interval '1 day','production',1),('cancelled',NULL,interval '1 hour','production',0),('pending',NULL,interval '1 hour','test',0)) v(st,ult,idade,amb,q) LOOP
  UPDATE ec_private.pix_assinatura SET status=caso.st,conferido_em=now()-caso.ult,criado_em=now()-caso.idade,cobertura_ate=now()+interval '9 days' WHERE id=x;
  SELECT count(*) INTO n FROM public.reivindicar_pix_para_conferir(caso.amb) z WHERE z.pix_id=x AND z.pagamento_id='901'; IF n<>caso.q THEN RAISE EXCEPTION 'vez do pix: % deu %',caso,n; END IF; END LOOP;
 IF has_function_privilege('authenticated','public.registrar_pix_assinatura(uuid,text,text,numeric,text,timestamptz,timestamptz,text)','EXECUTE') OR has_function_privilege('authenticated','public.vincular_pix_assinatura(uuid,text,text,text,timestamptz)','EXECUTE')
  OR has_function_privilege('anon','public.preparar_pix_assinatura(uuid)','EXECUTE') OR has_table_privilege('authenticated','ec_private.pix_assinatura','SELECT') THEN RAISE EXCEPTION 'permissão a mais'; END IF;
END $$;
ROLLBACK;
