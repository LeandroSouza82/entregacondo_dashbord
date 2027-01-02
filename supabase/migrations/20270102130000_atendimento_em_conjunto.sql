-- Divide o tempo entre as atas atendidas juntas no mesmo cartório.
CREATE OR REPLACE FUNCTION public.concluir_atendimento_entrega(
 p_entrega_id uuid,p_sucesso boolean,p_chegada_em timestamptz,p_conclusao_em timestamptz,p_comprovante jsonb DEFAULT '{}'::jsonb,p_motivo text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.entregas%ROWTYPE; result jsonb; arrival timestamptz; finish timestamptz; proof_path text; seconds integer; encerrada boolean; juntos integer:=1;
BEGIN
 SELECT * INTO e FROM public.entregas WHERE id=p_entrega_id FOR UPDATE;
 IF auth.uid() IS NULL OR NOT FOUND OR public.fn_usuario_pode_operar_motorista(e.empresa_id,e.motorista_id) IS NOT TRUE THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Acesso negado à tarefa.'); END IF;
 IF p_sucesso IS NULL THEN RETURN jsonb_build_object('sucesso',false,'mensagem','Resultado inválido.'); END IF;
 -- Same outcome retry never alters an immutable receipt or the statistics.
 encerrada:=e.status IN ('entregue','tentativa_falha','cancelada');
 IF encerrada THEN
 result:=public.registrar_conclusao_entrega(e.id,p_sucesso,p_motivo);
 -- Encerrada antes sem comprovante: o que o motorista registrou é guardado, nunca descartado.
 IF result->>'sucesso' IS DISTINCT FROM 'true' OR EXISTS(SELECT 1 FROM public.entrega_comprovantes c WHERE c.entrega_id=e.id) THEN RETURN result; END IF;
 END IF;
 arrival:=COALESCE(e.chegada_em,p_chegada_em); finish:=COALESCE(p_conclusao_em,now());
 IF arrival IS NULL OR arrival>finish OR finish>now()+interval '5 minutes' THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Marque sua chegada e confira o horário do aparelho.'); END IF;
 IF p_sucesso AND (jsonb_typeof(p_comprovante) IS DISTINCT FROM 'object' OR COALESCE(p_comprovante->>'recebedor_tipo','') NOT IN
 ('sindico','zelador','faxineiro','porteiro','vizinho','proprio_cliente','familiar','recepcao','funcionario','responsavel_coleta','outro','locker','correio','ata_registrada','leitura_concluida')) THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Informe quem recebeu ou entregou o pacote.'); END IF;
 -- Resultado de serviço: só para a tarefa "outros", nunca para entrega ou coleta.
 IF p_sucesso AND p_comprovante->>'recebedor_tipo' IN ('ata_registrada','leitura_concluida') AND e.tipo_tarefa IS DISTINCT FROM 'outros' THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Este resultado é só para registro de ata ou leitura.'); END IF;
 -- Sem ninguém para assinar, a foto é a prova.
 IF p_sucesso AND p_comprovante->>'recebedor_tipo' IN ('locker','correio') AND NULLIF(p_comprovante->>'foto_path','') IS NULL THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Tire a foto para confirmar no locker ou no correio.'); END IF;
 IF length(COALESCE(p_comprovante->>'recebedor_nome',''))>160 OR length(COALESCE(p_comprovante->>'observacao',''))>1000 THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Nome ou observação excede o limite.'); END IF;
 FOREACH proof_path IN ARRAY ARRAY[NULLIF(p_comprovante->>'foto_path',''),NULLIF(p_comprovante->>'assinatura_path','')] LOOP
 IF proof_path IS NOT NULL AND (split_part(proof_path,'/',1)<>e.empresa_id::text OR split_part(proof_path,'/',2)<>auth.uid()::text OR split_part(proof_path,'/',3)<>e.id::text
 OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='entregas-comprovantes' AND o.name=proof_path)) THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Comprovante não enviado ou sem autorização.'); END IF;
 END LOOP;
 -- Atas do mesmo cartório atendidas juntas: cada uma fica com a sua parte do tempo,
 -- e a soma do dia continua igual ao tempo real. Chegada e conclusão não mudam.
 IF jsonb_typeof(p_comprovante->'atendimentos_juntos')='number' AND (p_comprovante->>'atendimentos_juntos')::numeric BETWEEN 2 AND 50
  AND e.tipo_tarefa='outros' THEN juntos:=floor((p_comprovante->>'atendimentos_juntos')::numeric)::integer; END IF;
 seconds:=GREATEST(0,floor(extract(epoch FROM (finish-arrival))/juntos)::integer);
 IF NOT encerrada THEN
 result:=public.registrar_conclusao_entrega(e.id,p_sucesso,p_motivo,GREATEST(0.01,seconds/60.0),0,arrival,finish);
 IF result->>'sucesso' IS DISTINCT FROM 'true' THEN RETURN result; END IF;
 UPDATE public.entregas SET chegada_em=arrival WHERE id=e.id;
 END IF;
 INSERT INTO public.entrega_comprovantes(entrega_id,empresa_id,registrado_por,recebedor_tipo,recebedor_nome,observacao,foto_path,assinatura_path,chegada_em,concluida_em,duracao_segundos,latitude,longitude)
 VALUES(e.id,e.empresa_id,auth.uid(),CASE WHEN p_sucesso THEN p_comprovante->>'recebedor_tipo' ELSE 'tentativa_falha' END,
 NULLIF(trim(p_comprovante->>'recebedor_nome'),''),NULLIF(trim(p_comprovante->>'observacao'),''),NULLIF(p_comprovante->>'foto_path',''),NULLIF(p_comprovante->>'assinatura_path',''),arrival,finish,seconds,
 (p_comprovante->>'latitude')::double precision,(p_comprovante->>'longitude')::double precision);
 RETURN result||jsonb_build_object('duracao_segundos',seconds);
END $$;
REVOKE ALL ON FUNCTION public.concluir_atendimento_entrega(uuid,boolean,timestamptz,timestamptz,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.concluir_atendimento_entrega(uuid,boolean,timestamptz,timestamptz,jsonb,text) TO authenticated;
