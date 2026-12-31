-- Relatos: o gestor envia e acompanha os seus; só o suporte vê todos, com as imagens.
BEGIN;
DO $$
DECLARE e uuid:='b2000000-0000-0000-0000-000000000001'; o uuid:='b2000000-0000-0000-0000-000000000009'; g uuid:='b2000000-0000-0000-0000-000000000002'; s uuid:='b2000000-0000-0000-0000-000000000003'; m uuid:='b2000000-0000-0000-0000-000000000004'; img text; r jsonb; n int; caso record;
BEGIN
 img:=e||'/'||g||'/'||gen_random_uuid()||'.jpg';
 INSERT INTO auth.users(id,email,email_confirmed_at) VALUES(g,'gestor-r@example.test',now()),(s,'suporte-r@example.test',now()),(m,'motorista-r@example.test',now());
 INSERT INTO public.empresas(id,nome,codigo_convite) VALUES(e,'Relatos','REL-1'),(o,'Outra','REL-2');
 INSERT INTO public.empresa_membros(empresa_id,user_id,papel,status) VALUES(e,g,'admin','aprovado'),(e,m,'motorista','aprovado'),(o,s,'admin','aprovado');
 INSERT INTO ec_private.assinaturas_empresas(empresa_id,titular_id,teste_inicio,teste_fim) VALUES(e,g,now()-interval '60 days',now()-interval '30 days');
 INSERT INTO ec_private.suporte VALUES(s);
 PERFORM set_config('request.jwt.claim.role','authenticated',true); PERFORM set_config('request.jwt.claim.sub',g::text,true);
 IF NOT public.fn_pode_enviar_imagem_relato(img) THEN RAISE EXCEPTION 'gestor não consegue anexar'; END IF;
 FOR caso IN SELECT * FROM (VALUES(o||'/'||g||'/'||gen_random_uuid()||'.jpg'),(e||'/'||m||'/'||gen_random_uuid()||'.jpg'),(e||'/'||g||'/../x.jpg'),(e||'/'||g||'/'||gen_random_uuid()||'.html'),(NULL)) v(nome) LOOP
  IF public.fn_pode_enviar_imagem_relato(caso.nome) THEN RAISE EXCEPTION 'FURO caminho %',caso.nome; END IF; END LOOP;
 -- Imagem que não foi enviada, texto curto e assunto estranho são recusados.
 FOR caso IN SELECT * FROM (VALUES('pagamento','O cartão foi recusado.',ARRAY[img]),('pagamento','curto','{}'::text[]),('invadir','Descrição completa aqui','{}'),('outro','Descrição completa aqui',ARRAY['a','b','c','d'])) v(a,d,i) LOOP
  BEGIN PERFORM public.registrar_relato(e,caso.a,caso.d,caso.i); RAISE EXCEPTION 'FURO relato %',caso; EXCEPTION WHEN invalid_parameter_value THEN NULL; END; END LOOP;
 INSERT INTO storage.objects(bucket_id,name) VALUES('relatos-imagens',img);
 -- Plano vencido também relata.
 r:=public.registrar_relato(e,'pagamento','  O sistema não permite essa transação.  ',ARRAY[img],'{"navegador":"teste"}');
 IF (r->>'numero')::int IS NULL THEN RAISE EXCEPTION 'sem protocolo'; END IF;
 r:=public.meus_relatos(e)->0; IF r->>'descricao'<>'O sistema não permite essa transação.' OR r->>'status'<>'novo' OR (r->>'imagens')::int<>1 OR r ? 'contexto' THEN RAISE EXCEPTION 'meus relatos: %',r; END IF;
 IF public.relatos_novos() IS NOT NULL THEN RAISE EXCEPTION 'cliente vê contagem do suporte'; END IF;
 BEGIN PERFORM public.listar_relatos_suporte(); RAISE EXCEPTION 'FURO cliente listou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.atualizar_relato((r->>'id')::uuid,'resolvido'); RAISE EXCEPTION 'FURO cliente respondeu'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.registrar_relato(o,'outro','Relato em outra empresa'); RAISE EXCEPTION 'FURO outra empresa'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',m::text,true);
 IF public.fn_pode_ver_imagem_relato(img) THEN RAISE EXCEPTION 'motorista vê a imagem'; END IF;
 BEGIN PERFORM public.registrar_relato(e,'outro','Relato de motorista no painel'); RAISE EXCEPTION 'FURO motorista relatou'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Suporte: vê, responde e a resposta chega ao cliente.
 PERFORM set_config('request.jwt.claim.sub',s::text,true);
 IF NOT public.fn_pode_ver_imagem_relato(img) OR public.relatos_novos()<>1 THEN RAISE EXCEPTION 'suporte sem acesso'; END IF;
 r:=public.listar_relatos_suporte()->0; IF r->>'empresa'<>'Relatos' OR r->>'email'<>'gestor-r@example.test' OR r->'imagens'->>0<>img OR r->'contexto'->>'navegador'<>'teste' THEN RAISE EXCEPTION 'caixa de entrada: %',r; END IF;
 PERFORM public.atualizar_relato((r->>'id')::uuid,'resolvido',' Corrigido. ');
 IF public.relatos_novos()<>0 OR jsonb_array_length(public.listar_relatos_suporte())<>0 OR jsonb_array_length(public.listar_relatos_suporte(true))<>1 THEN RAISE EXCEPTION 'atualização'; END IF;
 PERFORM set_config('request.jwt.claim.sub',g::text,true);
 IF public.meus_relatos(e)->0->>'resposta'<>'Corrigido.' THEN RAISE EXCEPTION 'resposta não chegou'; END IF;
 FOR n IN 1..9 LOOP PERFORM public.registrar_relato(e,'outro','Relato repetido número '||n); END LOOP;
 BEGIN PERFORM public.registrar_relato(e,'outro','Relato acima do limite'); RAISE EXCEPTION 'FURO sem limite'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF has_function_privilege('anon','public.registrar_relato(uuid,text,text,text[],jsonb)','EXECUTE') OR has_table_privilege('authenticated','ec_private.relatos','SELECT') OR has_table_privilege('authenticated','ec_private.suporte','INSERT') THEN RAISE EXCEPTION 'permissão a mais'; END IF;
END $$;
ROLLBACK;
