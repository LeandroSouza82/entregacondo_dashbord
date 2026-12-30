-- Resolver um problema: só a gestão da empresa, uma vez só, sem apagar o histórico.
BEGIN;
INSERT INTO public.clientes_enderecos(id,empresa_id,nome_identificador,endereco_completo,numero,bairro,cidade,cep,latitude,longitude,whatsapp_cliente)
VALUES('0c000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','Ed. Porto Belo','Rua A, 1','1','Centro','Palhoça','88000-000',-27.6,-48.6,'5548977776666');
INSERT INTO public.entregas(id,empresa_id,motorista_id,cliente_endereco_id,codigo_rastreio,destinatario_nome,status,observacoes_gestor) VALUES
('0e000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','c1000000-0000-0000-0000-000000000001','0c000000-0000-0000-0000-000000000001','OC-1','Ed. Porto Belo','tentativa_falha','Boletos'),
('0e000000-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','c1000000-0000-0000-0000-000000000001','0c000000-0000-0000-0000-000000000001','OC-2','Ed. Porto Belo','tentativa_falha',NULL),
('0e000000-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','c1000000-0000-0000-0000-000000000001','0c000000-0000-0000-0000-000000000001','OC-3','Ed. Porto Belo','entregue',NULL),
('0e000000-0000-0000-0000-000000000004','11111111-1111-1111-1111-111111111111','c1000000-0000-0000-0000-000000000001','0c000000-0000-0000-0000-000000000001','OC-4','Ed. Porto Belo','tentativa_falha',NULL);
CREATE FUNCTION pg_temp.recusa(comando text, trecho text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE comando; EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%'||trecho||'%' THEN RETURN; END IF;
    RAISE EXCEPTION 'erro inesperado em %: %', comando, SQLERRM;
  END;
  RAISE EXCEPTION 'deveria recusar: %', comando;
END $$;

SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.recusa($q$SELECT public.cancelar_entrega_com_problema('0e000000-0000-0000-0000-000000000001')$q$,'Sem permissão');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.recusa($q$SELECT public.tentar_entrega_novamente('0e000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001')$q$,'Sem permissão');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.recusa($q$SELECT public.cancelar_entrega_com_problema('0e000000-0000-0000-0000-000000000003')$q$,'não está com problema');
DO $$ DECLARE r jsonb; n public.entregas%ROWTYPE; BEGIN
  -- Motorista de outra empresa: nada é criado e o problema continua aberto.
  r := public.tentar_entrega_novamente('0e000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001');
  IF (r->>'sucesso')::boolean OR EXISTS(SELECT 1 FROM public.ocorrencias_resolvidas) THEN RAISE EXCEPTION 'motorista de outra empresa aceito'; END IF;
  r := public.tentar_entrega_novamente('0e000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001');
  SELECT * INTO n FROM public.entregas WHERE id = (r->>'nova_entrega_id')::uuid;
  IF n.status <> 'atribuida' OR n.destinatario_telefone <> '5548977776666' OR n.observacoes_gestor <> 'Boletos' OR n.codigo_rastreio = 'OC-1' THEN RAISE EXCEPTION 'nova tentativa incompleta: %', n; END IF;
  IF (SELECT status FROM public.entregas WHERE id='0e000000-0000-0000-0000-000000000001') <> 'tentativa_falha' THEN RAISE EXCEPTION 'histórico alterado'; END IF;
  r := public.cancelar_entrega_com_problema('0e000000-0000-0000-0000-000000000002');
  IF (SELECT count(*) FROM public.ocorrencias_resolvidas) <> 2 THEN RAISE EXCEPTION 'gestão não enxerga as resoluções'; END IF;
  r := public.vincular_nova_tentativa('0e000000-0000-0000-0000-000000000004','0e000000-0000-0000-0000-000000000003');
END $$;
SELECT pg_temp.recusa($q$SELECT public.tentar_entrega_novamente('0e000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001')$q$,'já foi resolvido');
SELECT pg_temp.recusa($q$SELECT public.cancelar_entrega_com_problema('0e000000-0000-0000-0000-000000000002')$q$,'já foi resolvido');
SELECT pg_temp.recusa($q$INSERT INTO public.ocorrencias_resolvidas(entrega_id,empresa_id,resolucao) VALUES('0e000000-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','cancelada')$q$,'permission denied');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.ocorrencias_resolvidas) THEN RAISE EXCEPTION 'outra empresa enxerga as resoluções'; END IF; END $$;
RESET ROLE;
ROLLBACK;
