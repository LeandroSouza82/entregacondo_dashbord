-- Local synthetic test: linking an existing fleet driver with explicit vehicle approval.
BEGIN;
DO $$
DECLARE
 company uuid:='11111111-1111-1111-1111-111111111111';
 driver uuid:='99999999-9999-9999-9999-999999999999';
 manager uuid:='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 car uuid; fleet uuid; request uuid; revision integer;
 result jsonb; reservation jsonb; angle text; path text;
BEGIN
 SELECT id INTO car FROM public.veiculos_motoristas WHERE user_id=driver;
 SELECT id INTO request FROM public.solicitacoes_acesso WHERE user_id=driver AND empresa_id=company;
 INSERT INTO public.motoristas(empresa_id,nome,telefone,veiculo_modelo,veiculo_placa)
 VALUES(company,'Motorista existente','000','Veículo antigo','OLD1A24') RETURNING id INTO fleet;
 PERFORM set_config('request.jwt.claim.sub',driver::text,true);
 FOREACH angle IN ARRAY ARRAY['frente','lado_direito','lado_esquerdo','traseira'] LOOP
  reservation:=public.reservar_upload_evidencia(company,'foto_veiculo',angle||'.jpg',angle);
  path:=reservation->>'storage_path';
  INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',path,'{"size":500,"mimetype":"image/jpeg"}');
  result:=public.anexar_documento_veiculo(car,'foto_veiculo',angle||'.jpg',path,500,angle);
  IF result->>'sucesso'<>'true' THEN RAISE EXCEPTION 'Fixture photo failed: %',result; END IF;
 END LOOP;
 reservation:=public.reservar_upload_evidencia(company,'crlv','crlv.pdf'); path:=reservation->>'storage_path';
 INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('veiculos-documentos',path,'{"size":500,"mimetype":"application/pdf"}');
 result:=public.anexar_documento_veiculo(car,'crlv','crlv.pdf',path,500);
 IF result->>'sucesso'<>'true' THEN RAISE EXCEPTION 'Fixture CRLV failed: %',result; END IF;
 SELECT revisao INTO revision FROM public.veiculos_motoristas WHERE id=car;
 PERFORM set_config('request.jwt.claim.sub',manager::text,true);
 result:=public.aprovar_solicitacao_motorista(request,fleet,false,NULL,NULL,true,revision);
 IF result->>'sucesso'<>'true' THEN RAISE EXCEPTION 'Link approval failed: %',result; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.motoristas WHERE id=fleet AND user_id=driver AND empresa_id=company AND veiculo_tipo='carro' AND veiculo_modelo='Fiat Mobi' AND veiculo_placa='ABC1D25') THEN RAISE EXCEPTION 'Explicit approval left old fleet data'; END IF;
END $$;
ROLLBACK;
