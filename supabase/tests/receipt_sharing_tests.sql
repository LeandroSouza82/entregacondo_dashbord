-- Synthetic fixtures in a disposable PostgreSQL only.
BEGIN;
CREATE TEMP TABLE receipt_checks(label text);
CREATE FUNCTION pg_temp.assert_receipt(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Receipt sharing: %',label; END IF; INSERT INTO receipt_checks VALUES(label); END $$;
CREATE FUNCTION pg_temp.reject_receipt(statement text,expected text,label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN
  IF SQLERRM !~* expected THEN RAISE EXCEPTION 'Unexpected failure in %: %',label,SQLERRM; END IF;blocked:=true;
 END;
 PERFORM pg_temp.assert_receipt(blocked,label);
END $$;
CREATE FUNCTION pg_temp.receipt_media_token(lifetime interval, signature text) RETURNS text LANGUAGE sql AS $$
 SELECT 'test.'||rtrim(translate(encode(convert_to(jsonb_build_object('exp',floor(extract(epoch FROM now()+lifetime)))::text,'UTF8'),'base64'),'+/','-_'),'=')||'.'||signature;
$$;
DO $$
DECLARE company uuid:='11111111-1111-1111-1111-111111111111'; driver uuid:='c1000000-0000-0000-0000-000000000001';
 p uuid:='da100000-0000-0000-0000-000000000001'; q uuid:='da200000-0000-0000-0000-000000000001'; foreign_task uuid:=gen_random_uuid(); addr uuid;
 photo text; signature text; photo_url text; signature_url text; result jsonb;
 car uuid; angle text; reservation jsonb; rev int;
BEGIN
 -- Same real authorization prerequisites as the operational receipt tests.
 PERFORM set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
 SELECT id INTO car FROM public.veiculos_motoristas WHERE user_id=auth.uid();
 FOREACH angle IN ARRAY ARRAY['frente','lado_direito','lado_esquerdo','traseira'] LOOP
  reservation:=public.reservar_upload_evidencia(company,'foto_veiculo',angle||'.jpg',angle);
  INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',reservation->>'storage_path','{"size":500,"mimetype":"image/jpeg"}');
  PERFORM public.anexar_documento_veiculo(car,'foto_veiculo',angle||'.jpg',reservation->>'storage_path',500,angle);
 END LOOP;
 reservation:=public.reservar_upload_evidencia(company,'crlv','crlv.pdf');
 INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',reservation->>'storage_path','{"size":500,"mimetype":"application/pdf"}');
 PERFORM public.anexar_documento_veiculo(car,'crlv','crlv.pdf',reservation->>'storage_path',500);
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
 SELECT revisao INTO rev FROM public.veiculos_motoristas WHERE id=car;PERFORM public.analisar_veiculo_motorista(car,true,rev);
 INSERT INTO public.clientes_enderecos(empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude)
 VALUES(company,'Receipt fixture','Rua teste','1','Centro','Palhoça','88132292',-27.63,-48.68) RETURNING id INTO addr;
 INSERT INTO public.entregas(id,empresa_id,motorista_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,status)
 VALUES(p,company,driver,addr,'SHARE-P','CLIENT-A','entregue'),(q,company,driver,addr,'SHARE-Q','CLIENT-B','entregue');
 photo:=company::text||'/cccccccc-cccc-cccc-cccc-cccccccccccc/'||p::text||'/foto.jpg';
 signature:=company::text||'/cccccccc-cccc-cccc-cccc-cccccccccccc/'||p::text||'/assinatura.png';
 INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('entregas-comprovantes',photo,'{"mimetype":"image/jpeg"}'),('entregas-comprovantes',signature,'{"mimetype":"image/png"}');
 INSERT INTO public.entrega_comprovantes(entrega_id,empresa_id,registrado_por,recebedor_tipo,recebedor_nome,foto_path,assinatura_path,chegada_em,concluida_em,duracao_segundos,latitude,longitude)
 VALUES(p,company,'cccccccc-cccc-cccc-cccc-cccccccccccc','porteiro','Pessoa A',photo,signature,now()-interval '2 minutes',now(),120,-27.63,-48.68),
 (q,company,'cccccccc-cccc-cccc-cccc-cccccccccccc','zelador','Pessoa B',NULL,NULL,now()-interval '3 minutes',now(),180,NULL,NULL);
 UPDATE public.motoristas SET nome='Carlos Sobrenome Reservado' WHERE id=driver;
 photo_url:='https://test.supabase.co/storage/v1/object/sign/entregas-comprovantes/'||photo||'?token='||pg_temp.receipt_media_token(interval '31 days','photo');
 signature_url:='https://test.supabase.co/storage/v1/object/sign/entregas-comprovantes/'||signature||'?token='||pg_temp.receipt_media_token(interval '31 days','signature');
 PERFORM pg_temp.assert_receipt((SELECT public=false FROM storage.buckets WHERE id='entregas-comprovantes'),'bucket is private');
 PERFORM pg_temp.assert_receipt(NOT EXISTS(SELECT FROM pg_policies WHERE schemaname='storage' AND policyname='comprovante_publico_download'),'no public bucket policy');
 PERFORM pg_temp.assert_receipt(NOT has_function_privilege('anon','public.obter_comprovante_publico(uuid)','EXECUTE'),'UUID endpoint is not anonymous');
 PERFORM pg_temp.assert_receipt(NOT has_schema_privilege('authenticated','ec_private','USAGE') AND NOT has_table_privilege('anon','ec_private.receipt_shares','SELECT'),'share secrets are private');
 result:=public.criar_compartilhamento_comprovante(p,repeat('a',64),photo_url,signature_url);
 PERFORM pg_temp.assert_receipt(result->>'sucesso'='true' AND (result->>'expira_em')::timestamptz BETWEEN now()+interval '29 days 23 hours 59 minutes' AND now()+interval '30 days 1 minute','manager creates 30-day limited lifetime share');
 PERFORM pg_temp.assert_receipt((SELECT token_hash=sha256(convert_to(repeat('a',64),'UTF8')) AND octet_length(token_hash)=32 FROM ec_private.receipt_shares WHERE entrega_id=p),'only token hash is persisted');
 result:=public.obter_comprovante_compartilhado(repeat('a',64));
 PERFORM pg_temp.assert_receipt(result->>'destinatario_nome'='CLIENT-A' AND result->>'recebedor_nome'='Pessoa A' AND result->>'foto_url'=photo_url AND result->>'assinatura_url'=signature_url,'share returns chosen receipt and exact media');
 PERFORM pg_temp.assert_receipt(NOT (result ?| ARRAY['motorista_id','registrado_por','token_hash','paradas','foto_path','assinatura_path']) AND result::text NOT LIKE '%CLIENT-B%','no unrelated operational or storage payload');
 PERFORM pg_temp.assert_receipt(result->>'codigo_rastreio'='SHARE-P' AND (result->>'chegada_em')::timestamptz=now()-interval '2 minutes' AND (result->>'latitude')::numeric=-27.63 AND (result->>'longitude')::numeric=-48.68,'share shows order code, arrival and confirmation place');
 PERFORM pg_temp.assert_receipt((SELECT position(' ' IN btrim(nome))>0 AND result->>'motorista_nome'=split_part(btrim(nome),' ',1) AND result::text NOT LIKE '%'||nome||'%' FROM public.motoristas WHERE id=driver),'share shows only the driver first name');
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(p::text)->>'sucesso'='false' AND public.obter_comprovante_compartilhado(repeat('0',64))->>'sucesso'='false','UUID and guessed token expose nothing');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,'short',photo_url,signature_url),'Token inválido','short token rejected');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,NULL,%L)',p,repeat('b',64),signature_url),'imagens temporárias','missing image URL rejected');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('b',64),replace(photo_url,p::text,q::text),signature_url),'imagens temporárias','another receipt image rejected');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('b',64),'https://test.supabase.co/storage/v1/object/public/entregas-comprovantes/'||photo,signature_url),'imagens temporárias','public object URL rejected');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('b',64),'javascript:alert(1)',signature_url),'imagens temporárias','unsafe URL rejected');
 PERFORM public.criar_compartilhamento_comprovante(q,repeat('b',64),NULL,NULL);
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('b',64),photo_url,signature_url),'unique constraint','token collision rolls back atomically');
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('a',64))->>'destinatario_nome'='CLIENT-A' AND public.obter_comprovante_compartilhado(repeat('b',64))->>'destinatario_nome'='CLIENT-B','collision preserves both previous shares');
 PERFORM set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('c',64),photo_url,signature_url),'gestão da empresa','other company cannot create share');
 PERFORM pg_temp.reject_receipt(format('SELECT public.revogar_compartilhamento_comprovante(%L)',p),'gestão obrigatório','other company cannot revoke share');
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_publico(p)->>'sucesso'='false','authenticated UUID lookup remains company scoped');
 PERFORM set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('c',64),photo_url,signature_url),'gestão da empresa','driver cannot issue public shares');
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('c',64),photo_url,signature_url),'gestão da empresa','anonymous cannot issue share');
 PERFORM pg_temp.reject_receipt(format('SELECT public.obter_comprovante_publico(%L)',p),'Entre na sua conta','no-auth UUID lookup blocked even as privileged connection');
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
 PERFORM public.criar_compartilhamento_comprovante(p,repeat('c',64),photo_url,signature_url);
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('a',64))->>'sucesso'='false' AND public.obter_comprovante_compartilhado(repeat('c',64))->>'sucesso'='true','new share revokes old token');
 UPDATE ec_private.receipt_shares SET expires_at=now()-interval '1 second' WHERE entrega_id=p;
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('c',64))->>'sucesso'='false','expired token exposes no receipt');
 UPDATE ec_private.receipt_shares SET expires_at=now()+interval '55 minutes' WHERE entrega_id=p;
 UPDATE public.empresas SET ativa=false WHERE id=company;
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('c',64))->>'sucesso'='false','inactive company blocks sharing');
 UPDATE public.empresas SET ativa=true WHERE id=company;
 UPDATE public.empresa_membros SET status='suspenso' WHERE empresa_id=company AND user_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('c',64))->>'sucesso'='false','suspended issuer cannot keep a public share');
 UPDATE public.empresa_membros SET status='aprovado' WHERE empresa_id=company AND user_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 UPDATE public.entrega_comprovantes SET foto_path=replace(photo,'foto.jpg','outra.jpg') WHERE entrega_id=p;
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('c',64))->>'sucesso'='false','changed receipt media invalidates old share');
 UPDATE public.entrega_comprovantes SET foto_path=photo WHERE entrega_id=p;
 PERFORM public.revogar_compartilhamento_comprovante(p);
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('c',64))->>'sucesso'='false' AND public.obter_comprovante_compartilhado(repeat('b',64))->>'sucesso'='true','revocation is limited to chosen receipt');
 -- Old clients signing media for one hour keep a safe, shorter share deadline.
 PERFORM pg_temp.assert_receipt(ec_private.receipt_media_expiry('not-a-signed-token') IS NULL,'invalid media expiry is rejected safely');
 result:=public.criar_compartilhamento_comprovante(p,repeat('f',64),split_part(photo_url,'?token=',1)||'?token='||pg_temp.receipt_media_token(interval '1 hour','photo'),signature_url);
 PERFORM pg_temp.assert_receipt((result->>'expira_em')::timestamptz BETWEEN now()+interval '54 minutes' AND now()+interval '56 minutes','legacy one-hour media bounds share expiry');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('f',64),split_part(photo_url,'?token=',1)||'?token='||pg_temp.receipt_media_token(interval '-1 hour','photo'),signature_url),'expiraram','expired media cannot create a share');
 PERFORM pg_temp.reject_receipt(format('SELECT public.criar_compartilhamento_comprovante(%L,%L,%L,%L)',p,repeat('f',64),split_part(photo_url,'?token=',1)||'?token=invalid.payload.signature',signature_url),'novamente','invalid media expiry cannot create a share');
 -- Fresh token for the actual anonymous-role check below.
 PERFORM public.criar_compartilhamento_comprovante(p,repeat('d',64),photo_url,signature_url);
END $$;
-- The failure reason is read from the existing immutable history, never another attendance.
DO $$
DECLARE company uuid:='11111111-1111-1111-1111-111111111111';
 task uuid:=gen_random_uuid(); other_task uuid:='da200000-0000-0000-0000-000000000001'; addr uuid; result jsonb;
BEGIN
 SELECT cliente_endereco_id INTO addr FROM public.entregas WHERE id=other_task;
 INSERT INTO public.entregas(id,empresa_id,motorista_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,status)
 VALUES(task,company,'c1000000-0000-0000-0000-000000000001',addr,'SHARE-FAIL','CLIENT-FAIL','tentativa_falha');
 INSERT INTO public.entrega_comprovantes(entrega_id,empresa_id,registrado_por,recebedor_tipo,chegada_em,concluida_em,duracao_segundos)
 VALUES(task,company,'cccccccc-cccc-cccc-cccc-cccccccccccc','tentativa_falha',now(),now(),0);
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
 PERFORM public.criar_compartilhamento_comprovante(task,repeat('e',64));
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('e',64))->>'motivo_falha' IS NULL,'legacy failure without history does not invent a reason');
 INSERT INTO public.historico_atendimentos(entrega_id,cliente_endereco_id,motorista_id,tempo_total_minutos,data_hora_chegada,data_hora_conclusao,sucesso,motivo_falha)
 VALUES(task,addr,'c1000000-0000-0000-0000-000000000001',1,now(),now(),false,'Portaria fechada'),
 (other_task,addr,'c1000000-0000-0000-0000-000000000001',1,now(),now(),false,'Outro atendimento');
 result:=public.obter_comprovante_compartilhado(repeat('e',64));
 PERFORM pg_temp.assert_receipt(result->>'motivo_falha'='Portaria fechada' AND result->>'recebedor_tipo'='tentativa_falha','failure reason belongs only to shared attendance');
 PERFORM pg_temp.assert_receipt(public.obter_comprovante_compartilhado(repeat('b',64))->>'motivo_falha' IS NULL,'successful receipt never exposes a failure reason');
END $$;
GRANT SELECT ON storage.objects TO anon; -- Test RLS even if Storage grants table access.
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF public.obter_comprovante_compartilhado(repeat('e',64))->>'motivo_falha'<>'Portaria fechada' THEN RAISE EXCEPTION 'Anonymous failure reason missing';END IF;
 IF public.obter_comprovante_compartilhado(repeat('d',64))->>'destinatario_nome'<>'CLIENT-A' THEN RAISE EXCEPTION 'Anonymous token reader failed';END IF;
 IF EXISTS(SELECT FROM storage.objects WHERE bucket_id='entregas-comprovantes') THEN RAISE EXCEPTION 'Anonymous can list receipt images';END IF;
 BEGIN PERFORM public.obter_comprovante_publico('da100000-0000-0000-0000-000000000001');RAISE EXCEPTION 'Anonymous UUID endpoint executed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT pg_temp.assert_receipt(true,'real anon role reads only token RPC, not object list or UUID endpoint');
SELECT count(*) AS receipt_sharing_passed FROM receipt_checks;
ROLLBACK;
