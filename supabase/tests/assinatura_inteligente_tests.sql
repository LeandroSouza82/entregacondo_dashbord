-- Tolerância só para quem contratou e conferência automática sem repetir à toa.
BEGIN;
DO $$
DECLARE e uuid:='ae000000-0000-0000-0000-000000000001'; u uuid:='ae000000-0000-0000-0000-000000000002'; c uuid; r jsonb; n int; caso record;
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at) VALUES(u,'tolerancia@example.test',now());
 INSERT INTO public.empresas(id,nome,codigo_convite) VALUES(e,'Tolerância','TOL-1');
 INSERT INTO public.empresa_membros(empresa_id,user_id,papel,status) VALUES(e,u,'admin','aprovado');
 INSERT INTO ec_private.assinaturas_empresas(empresa_id,titular_id,teste_inicio,teste_fim) VALUES(e,u,now()-interval '32 days',now()-interval '2 days');
 INSERT INTO ec_private.checkouts_assinatura(empresa_id,preapproval_id,url,criado_em) VALUES(e,'sub-tol','https://www.mercadopago.com.br/x',now()-interval '20 days') RETURNING id INTO c;
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 FOR caso IN SELECT * FROM (VALUES ('pending',NULL::interval,'expirada',false),('authorized',NULL,'tolerancia',true),('cancelled',NULL,'expirada',false),('paused',NULL,'expirada',false),
   ('authorized',interval '10 days','ativa',true),('cancelled',interval '10 days','ativa',true),('authorized',-interval '6 days','tolerancia',true)) x(est,pago,espera,libera) LOOP
  UPDATE ec_private.checkouts_assinatura SET estado_provedor=caso.est WHERE id=c;
  UPDATE ec_private.assinaturas_empresas SET pago_ate=now()+caso.pago WHERE empresa_id=e;
  r:=public.obter_minha_assinatura(e);
  IF r->>'estado'<>caso.espera OR (r->>'operacional')::boolean<>caso.libera OR ec_private.empresa_assinatura_liberada(e)<>caso.libera THEN RAISE EXCEPTION 'tolerância %: %',caso,r; END IF;
 END LOOP;
 -- Passou dos 5 dias: bloqueia mesmo contratada. Suspensa nunca tem tolerância.
 UPDATE ec_private.assinaturas_empresas SET teste_inicio=now()-interval '90 days',teste_fim=now()-interval '60 days',pago_ate=now()-interval '5 days 1 minute' WHERE empresa_id=e;
 IF ec_private.empresa_assinatura_liberada(e) THEN RAISE EXCEPTION 'tolerância sem fim'; END IF;
 UPDATE ec_private.assinaturas_empresas SET pago_ate=now()-interval '1 day',suspensa=true WHERE empresa_id=e;
 IF public.obter_minha_assinatura(e)->>'estado'<>'suspensa' OR ec_private.empresa_assinatura_liberada(e) THEN RAISE EXCEPTION 'suspensa operando'; END IF;
 UPDATE ec_private.assinaturas_empresas SET suspensa=false WHERE empresa_id=e;
 INSERT INTO ec_private.pagamentos_assinatura(pagamento_id,checkout_id,status,atualizado_em,valor) VALUES('901',c,'rejected',now(),149.90);
 IF public.obter_minha_assinatura(e)->>'pagamento_estado'<>'rejected' THEN RAISE EXCEPTION 'não mostra a recusa'; END IF;

 BEGIN PERFORM * FROM public.reivindicar_assinaturas_para_conferir('production'); RAISE EXCEPTION 'FURO navegador conferiu';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 UPDATE ec_private.checkouts_assinatura SET conferido_em=now() WHERE id<>c;
 -- (última conferência, vence em, estado, ambiente pedido, deve conferir)
 FOR caso IN SELECT * FROM (VALUES (NULL::interval,interval '20 days','authorized','production',1),(interval '24 hours',interval '20 days','authorized','production',1),(interval '2 hours',interval '20 days','authorized','production',0),
   (interval '2 hours',interval '1 hour','authorized','production',1),(interval '2 hours',-interval '3 days','authorized','production',1),(interval '10 minutes',-interval '3 days','authorized','production',0),
   (interval '2 hours',-interval '20 days','authorized','production',0),(interval '24 hours',interval '20 days','cancelled','production',0),(interval '24 hours',interval '20 days','authorized','test',0)) x(ult,vence,est,amb,q) LOOP
  UPDATE ec_private.checkouts_assinatura SET conferido_em=now()-caso.ult,estado_provedor=caso.est WHERE id=c;
  UPDATE ec_private.assinaturas_empresas SET pago_ate=now()+caso.vence WHERE empresa_id=e;
  SELECT count(*) INTO n FROM public.reivindicar_assinaturas_para_conferir(caso.amb) x WHERE x.checkout_id=c AND x.preapproval_id='sub-tol';
  IF n<>caso.q THEN RAISE EXCEPTION 'vez errada: % deu %',caso,n; END IF;
  IF n=1 AND (SELECT conferido_em<>now() FROM ec_private.checkouts_assinatura WHERE id=c) THEN RAISE EXCEPTION 'não marcou a conferência'; END IF;
 END LOOP;
 IF has_function_privilege('authenticated','public.reivindicar_assinaturas_para_conferir(text,integer)','EXECUTE') OR has_function_privilege('authenticated','ec_private.conferir_assinaturas()','EXECUTE')
  OR has_function_privilege('anon','public.obter_minha_assinatura(uuid)','EXECUTE') THEN RAISE EXCEPTION 'permissão a mais'; END IF;
END $$;
ROLLBACK;
