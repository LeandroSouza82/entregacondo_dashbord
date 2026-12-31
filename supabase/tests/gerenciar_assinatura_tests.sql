-- Trocar o cartão, cancelar e voltar a assinar sem cobrar período já pago nem deixar dois contratos cobrando.
BEGIN;
DO $$
DECLARE e uuid:='b1000000-0000-0000-0000-000000000001'; u uuid:='b1000000-0000-0000-0000-000000000002'; fora uuid:='b1000000-0000-0000-0000-000000000003'; a uuid; b uuid; d uuid; r jsonb; n int; url text:='https://www.mercadopago.com.br/x'; fim timestamptz:=now()+interval '20 days';
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at) VALUES(u,'troca@example.test',now()),(fora,'fora2@example.test',now());
 INSERT INTO public.empresas(id,nome,codigo_convite) VALUES(e,'Troca','TROCA-1');
 INSERT INTO public.empresa_membros(empresa_id,user_id,papel,status) VALUES(e,u,'admin','aprovado');
 INSERT INTO ec_private.assinaturas_empresas(empresa_id,titular_id,teste_inicio,teste_fim,pago_ate) VALUES(e,u,now()-interval '60 days',now()-interval '30 days',fim);
 INSERT INTO ec_private.checkouts_assinatura(empresa_id,preapproval_id,url,estado_provedor) VALUES(e,'ct-a',url,'pending') RETURNING id INTO a;
 PERFORM set_config('request.jwt.claim.sub',u::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true);
 -- Sem cartão autorizado não há o que trocar.
 BEGIN PERFORM public.preparar_troca_cartao(e); RAISE EXCEPTION 'FURO trocou sem cartão'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 -- Contratação abandonada antes de pagar por Pix: a primeira cobrança precisa ir para o fim do período pago.
 r:=public.preparar_checkout_assinatura(e); IF NOT (r->>'renovar')::boolean THEN RAISE EXCEPTION 'cobraria período já pago: %',r; END IF;
 UPDATE ec_private.checkouts_assinatura SET estado_provedor='authorized' WHERE id=a;
 BEGIN PERFORM public.preparar_checkout_assinatura(e); RAISE EXCEPTION 'FURO contratou duas vezes'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',fora::text,true);
 BEGIN PERFORM public.preparar_troca_cartao(e); RAISE EXCEPTION 'FURO outra pessoa trocou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 -- O contrato novo não vale antes da autorização, e repetir o pedido reaproveita o mesmo.
 r:=public.preparar_troca_cartao(e); b:=(r->>'id')::uuid;
 IF b=a OR (r->>'inicio_cobranca')::timestamptz<>fim OR (public.preparar_troca_cartao(e)->>'id')::uuid<>b OR ec_private.assinatura_forma(e)<>'cartao' THEN RAISE EXCEPTION 'preparo da troca: %',r; END IF;
 BEGIN PERFORM public.contratos_substituidos(b); RAISE EXCEPTION 'FURO navegador consultou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 PERFORM public.vincular_checkout_assinatura(b,'ct-b',url);
 r:=public.consultar_checkout_assinatura(e); IF (r->>'id')::uuid<>a OR (r->'troca'->>'id')::uuid<>b THEN RAISE EXCEPTION 'consulta da troca: %',r; END IF;
 SELECT count(*) INTO n FROM public.reivindicar_assinaturas_para_conferir('production') z WHERE z.checkout_id=b; IF n<>1 THEN RAISE EXCEPTION 'troca com aviso perdido ficaria esquecida'; END IF;
 PERFORM public.sincronizar_assinatura_provedor(b,'ct-b','pending',now()-interval '3 minutes',fim,fim,'production');
 IF (SELECT id FROM ec_private.checkouts_assinatura WHERE empresa_id=e AND ativo)<>a THEN RAISE EXCEPTION 'assumiu antes da hora'; END IF;
 PERFORM public.sincronizar_assinatura_provedor(b,'ct-b','authorized',now()-interval '2 minutes',fim,fim,'production');
 IF (SELECT id FROM ec_private.checkouts_assinatura WHERE empresa_id=e AND ativo)<>b THEN RAISE EXCEPTION 'cartão novo não assumiu'; END IF;
 IF (SELECT array_agg(z.preapproval_id) FROM public.contratos_substituidos(b) z)<>ARRAY['ct-a'] OR EXISTS(SELECT 1 FROM public.contratos_substituidos(a)) THEN RAISE EXCEPTION 'contrato a encerrar'; END IF;
 -- Aviso atrasado do contrato antigo não devolve o lugar a ele.
 PERFORM public.sincronizar_assinatura_provedor(a,'ct-a','authorized',now()-interval '1 minute',fim,fim,'production');
 IF (SELECT id FROM ec_private.checkouts_assinatura WHERE empresa_id=e AND ativo)<>b THEN RAISE EXCEPTION 'contrato antigo voltou'; END IF;
 PERFORM public.sincronizar_assinatura_provedor(a,'ct-a','cancelled',now(),fim,NULL,'production');
 IF EXISTS(SELECT 1 FROM public.contratos_substituidos(b)) THEN RAISE EXCEPTION 'já encerrado'; END IF;
 -- Cancelar mantém o acesso pago, sem os dias de tolerância, e permite assinar de novo a partir do fim.
 PERFORM public.sincronizar_assinatura_provedor(b,'ct-b','cancelled',now(),fim,NULL,'production');
 r:=public.obter_minha_assinatura(e);
 IF r->>'estado'<>'ativa' OR r->>'checkout_estado'<>'cancelled' OR (r->>'acesso_ate')::timestamptz<>fim OR r->>'forma' IS NOT NULL THEN RAISE EXCEPTION 'cancelada: %',r; END IF;
 r:=public.preparar_checkout_assinatura(e); d:=(r->>'id')::uuid;
 IF d IN (a,b) OR (r->>'inicio_cobranca')::timestamptz<>fim OR (r->>'renovar')::boolean THEN RAISE EXCEPTION 'reativação: %',r; END IF;
 IF has_function_privilege('anon','public.preparar_troca_cartao(uuid)','EXECUTE') OR has_function_privilege('authenticated','public.contratos_substituidos(uuid)','EXECUTE') THEN RAISE EXCEPTION 'permissão a mais'; END IF;
END $$;
ROLLBACK;
