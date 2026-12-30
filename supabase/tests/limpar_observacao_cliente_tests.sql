-- Só a gestão da empresa apaga a observação, e nada mais do cliente muda.
BEGIN;
INSERT INTO public.clientes_enderecos(id,empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude,whatsapp_cliente,observacoes_acesso,destinatario_padrao)
VALUES('0c000000-0000-0000-0000-000000000009','11111111-1111-1111-1111-111111111111','Ed. Limpar','Rua A, 1','1','Centro','Palhoça','88000-000',-27.6,-48.6,'5548977776666','Interfonar','Apto 2');
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.limpar_observacao_cliente('0c000000-0000-0000-0000-000000000009'); RAISE EXCEPTION 'outra empresa apagou';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN BEGIN PERFORM public.limpar_observacao_cliente('0c000000-0000-0000-0000-000000000009'); RAISE EXCEPTION 'motorista apagou';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE c public.clientes_enderecos%ROWTYPE; BEGIN
 PERFORM public.limpar_observacao_cliente('0c000000-0000-0000-0000-000000000009');
 SELECT * INTO c FROM public.clientes_enderecos WHERE id='0c000000-0000-0000-0000-000000000009';
 IF c.observacoes_acesso IS NOT NULL OR c.destinatario_padrao IS NOT NULL OR c.whatsapp_cliente<>'5548977776666' OR c.nome_identificador<>'Ed. Limpar' THEN RAISE EXCEPTION 'limpeza errada: %', c; END IF;
END $$;
RESET ROLE;
ROLLBACK;
