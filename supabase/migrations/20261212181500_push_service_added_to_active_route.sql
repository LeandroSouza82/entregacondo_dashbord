-- Push de serviços enviados ao motorista.
-- Serviços ofertados a um motorista que JÁ está com rota em andamento saem como
-- acréscimo ('nova_coleta': "Novo serviço na sua rota", toca 1 vez), mesmo que
-- cheguem numa rota de oferta nova. Sem rota em andamento: 'nova_rota' (toca 2 vezes).
CREATE OR REPLACE FUNCTION public.fn_enfileirar_push_servicos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE route_id uuid; kind text; amount int; target record;
BEGIN
 FOR target IN SELECT (NEW.resultado->>'rota_ativa_id')::uuid AS id,'nova_coleta'::text AS tipo,COALESCE((NEW.resultado->>'coletas_adicionadas')::int,0) AS qtd
 UNION ALL SELECT (NEW.resultado->>'nova_rota_id')::uuid,'nova_rota',0 LOOP
  route_id:=target.id;kind:=target.tipo;amount:=target.qtd;
  IF route_id IS NULL THEN CONTINUE; END IF;
  IF kind='nova_rota' THEN
   SELECT count(*) INTO amount FROM public.entregas WHERE rota_id=route_id AND empresa_id=NEW.empresa_id;
   IF EXISTS (
     SELECT 1 FROM public.rotas_planejadas novo
     JOIN public.rotas_planejadas ativa ON ativa.motorista_id=novo.motorista_id AND ativa.empresa_id=novo.empresa_id
     WHERE novo.id=route_id AND novo.empresa_id=NEW.empresa_id AND ativa.id<>novo.id AND ativa.status='em_execucao'
   ) THEN kind:='nova_coleta'; END IF;
  END IF;
  IF amount<=0 THEN CONTINUE; END IF;
  INSERT INTO public.push_envios(empresa_id,user_id,dispositivo_id,rota_id,evento,tipo,quantidade)
  SELECT NEW.empresa_id,m.user_id,d.id,r.id,NEW.chave||':'||r.id::text,kind,amount
  FROM public.rotas_planejadas r JOIN public.motoristas m ON m.id=r.motorista_id AND m.empresa_id=r.empresa_id AND m.ativo
  JOIN public.push_dispositivos d ON d.user_id=m.user_id AND d.empresa_id=r.empresa_id AND d.ativo AND d.token IS NOT NULL
  JOIN public.empresa_membros em ON em.empresa_id=r.empresa_id AND em.user_id=m.user_id AND em.motorista_id=m.id AND em.papel='motorista' AND em.status='aprovado'
  WHERE r.id=route_id AND r.empresa_id=NEW.empresa_id AND r.status IN ('planejada','em_execucao')
  ON CONFLICT(evento,dispositivo_id) DO NOTHING;
 END LOOP;
 RETURN NEW;
END $function$;
