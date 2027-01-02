-- Números usados ficam salvos por cliente; só a gestão da empresa lê e edita.
BEGIN;
INSERT INTO public.clientes_enderecos(id,empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude,whatsapp_cliente)
VALUES ('d0000000-0000-0000-0000-0000000000c1','11111111-1111-1111-1111-111111111111','Residencial Suíça','Rua A, 1','1','Centro','Palhoça','88130000',-27.64,-48.67,NULL);
INSERT INTO public.entregas(empresa_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,destinatario_telefone)
VALUES ('11111111-1111-1111-1111-111111111111','d0000000-0000-0000-0000-0000000000c1','EC-CT0001','Residencial Suíça','5548999990001'),
       ('11111111-1111-1111-1111-111111111111','d0000000-0000-0000-0000-0000000000c1','EC-CT0002','Residencial Suíça','5548999990001'),
       ('11111111-1111-1111-1111-111111111111','d0000000-0000-0000-0000-0000000000c1','EC-CT0003','Residencial Suíça','5548999990002');
-- Cartório: o celular fica só no pedido, porque o mesmo cadastro atende vários condomínios.
INSERT INTO public.clientes_enderecos(id,empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude,tipo_local)
VALUES ('d0000000-0000-0000-0000-0000000000c2','11111111-1111-1111-1111-111111111111','Cartório Teste','Rua B, 2','2','Centro','Palhoça','88130000',-27.64,-48.67,'cartorio');
INSERT INTO public.entregas(empresa_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,destinatario_telefone,tipo_tarefa)
VALUES ('11111111-1111-1111-1111-111111111111','d0000000-0000-0000-0000-0000000000c2','EC-CT0004','Residencial Suíça','5548999990001','outros');
DO $$ BEGIN
 IF (SELECT whatsapp_cliente FROM public.clientes_enderecos WHERE id='d0000000-0000-0000-0000-0000000000c2') IS NOT NULL
  OR EXISTS(SELECT 1 FROM public.clientes_contatos WHERE cliente_endereco_id='d0000000-0000-0000-0000-0000000000c2') THEN RAISE EXCEPTION 'celular gravado no cartório'; END IF;
END $$;
DO $$ BEGIN
 IF (SELECT vezes_usado FROM public.clientes_contatos WHERE telefone='5548999990001')<>2 THEN RAISE EXCEPTION 'contagem do contato errada'; END IF;
 IF (SELECT count(*) FROM public.clientes_contatos WHERE cliente_endereco_id='d0000000-0000-0000-0000-0000000000c1')<>2 THEN RAISE EXCEPTION 'contatos não salvos'; END IF;
 IF (SELECT whatsapp_cliente FROM public.clientes_enderecos WHERE id='d0000000-0000-0000-0000-0000000000c1')<>'5548999990002' THEN RAISE EXCEPTION 'último número não virou o padrão'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.clientes_contatos)<>2 THEN RAISE EXCEPTION 'gestor não lê os contatos'; END IF;
 IF (public.salvar_contato_cliente('d0000000-0000-0000-0000-0000000000c1','(48) 99999-0001','Zelador','João')->>'sucesso')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'não nomeou'; END IF;
 IF (public.salvar_contato_cliente('d0000000-0000-0000-0000-0000000000c1','123')->>'sucesso')::boolean THEN RAISE EXCEPTION 'telefone inválido aceito'; END IF;
 BEGIN INSERT INTO public.clientes_contatos(empresa_id,cliente_endereco_id,telefone) VALUES ('11111111-1111-1111-1111-111111111111','d0000000-0000-0000-0000-0000000000c1','5548999990009'); RAISE EXCEPTION 'insert direto permitido';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT funcao||'/'||nome FROM public.clientes_contatos WHERE telefone='5548999990001') IS DISTINCT FROM 'Zelador/João' THEN RAISE EXCEPTION 'função não gravada'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.clientes_contatos)<>0 THEN RAISE EXCEPTION 'outra empresa vê contatos'; END IF;
 BEGIN PERFORM public.salvar_contato_cliente('d0000000-0000-0000-0000-0000000000c1','5548999990003','Síndico'); RAISE EXCEPTION 'outra empresa gravou contato';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.clientes_contatos)<>0 THEN RAISE EXCEPTION 'motorista vê agenda'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
