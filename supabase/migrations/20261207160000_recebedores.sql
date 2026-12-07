-- Mais funções de quem recebe/entrega (masculino e feminino), Correios e locker, e sugestão do último recebedor.
CREATE OR REPLACE FUNCTION public.concluir_atendimento_entrega(
 p_entrega_id uuid,p_sucesso boolean,p_chegada_em timestamptz,p_conclusao_em timestamptz,p_comprovante jsonb DEFAULT '{}'::jsonb,p_motivo text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.entregas%ROWTYPE; result jsonb; arrival timestamptz; finish timestamptz; proof_path text; seconds integer;
BEGIN
 SELECT * INTO e FROM public.entregas WHERE id=p_entrega_id FOR UPDATE;
 IF auth.uid() IS NULL OR NOT FOUND OR public.fn_usuario_pode_operar_motorista(e.empresa_id,e.motorista_id) IS NOT TRUE THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Acesso negado à tarefa.'); END IF;
 IF p_sucesso IS NULL THEN RETURN jsonb_build_object('sucesso',false,'mensagem','Resultado inválido.'); END IF;
 -- Same outcome retry never alters an immutable receipt or the statistics.
 IF e.status IN ('entregue','tentativa_falha','cancelada') THEN
 RETURN public.registrar_conclusao_entrega(e.id,p_sucesso,p_motivo); END IF;
 arrival:=COALESCE(e.chegada_em,p_chegada_em); finish:=COALESCE(p_conclusao_em,now());
 IF arrival IS NULL OR arrival>finish OR finish>now()+interval '5 minutes' THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Marque sua chegada e confira o horário do aparelho.'); END IF;
 IF p_sucesso AND (jsonb_typeof(p_comprovante) IS DISTINCT FROM 'object' OR COALESCE(p_comprovante->>'recebedor_tipo','') NOT IN
 ('sindico','subsindico','zelador','porteiro','faxineiro','recepcao','seguranca','administrador_predial',
  'proprio_cliente','morador','familiar','vizinho','inquilino','diarista','caseiro',
  'funcionario','gerente','proprietario','correios','locker','responsavel_coleta','outro')) THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Informe quem recebeu ou entregou o pacote.'); END IF;
 IF length(COALESCE(p_comprovante->>'recebedor_nome',''))>160 OR length(COALESCE(p_comprovante->>'observacao',''))>1000 THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Nome ou observação excede o limite.'); END IF;
 FOREACH proof_path IN ARRAY ARRAY[NULLIF(p_comprovante->>'foto_path',''),NULLIF(p_comprovante->>'assinatura_path','')] LOOP
 IF proof_path IS NOT NULL AND (split_part(proof_path,'/',1)<>e.empresa_id::text OR split_part(proof_path,'/',2)<>auth.uid()::text OR split_part(proof_path,'/',3)<>e.id::text
 OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='entregas-comprovantes' AND o.name=proof_path)) THEN
 RETURN jsonb_build_object('sucesso',false,'mensagem','Comprovante não enviado ou sem autorização.'); END IF;
 END LOOP;
 seconds:=GREATEST(0,floor(extract(epoch FROM (finish-arrival)))::integer);
 result:=public.registrar_conclusao_entrega(e.id,p_sucesso,p_motivo,GREATEST(0.01,seconds/60.0),0,arrival,finish);
 IF result->>'sucesso' IS DISTINCT FROM 'true' THEN RETURN result; END IF;
 UPDATE public.entregas SET chegada_em=arrival WHERE id=e.id;
 INSERT INTO public.entrega_comprovantes(entrega_id,empresa_id,registrado_por,recebedor_tipo,recebedor_nome,observacao,foto_path,assinatura_path,chegada_em,concluida_em,duracao_segundos,latitude,longitude)
 VALUES(e.id,e.empresa_id,auth.uid(),CASE WHEN p_sucesso THEN p_comprovante->>'recebedor_tipo' ELSE 'tentativa_falha' END,
 NULLIF(trim(p_comprovante->>'recebedor_nome'),''),NULLIF(trim(p_comprovante->>'observacao'),''),NULLIF(p_comprovante->>'foto_path',''),NULLIF(p_comprovante->>'assinatura_path',''),arrival,finish,seconds,
 (p_comprovante->>'latitude')::double precision,(p_comprovante->>'longitude')::double precision);
 RETURN result||jsonb_build_object('duracao_segundos',seconds);
END $$;
REVOKE ALL ON FUNCTION public.concluir_atendimento_entrega(uuid,boolean,timestamptz,timestamptz,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.concluir_atendimento_entrega(uuid,boolean,timestamptz,timestamptz,jsonb,text) TO authenticated;

-- Sugere quem já recebeu/entregou neste mesmo endereço (ex.: "Zelador(a) · Gabriel"),
-- para o motorista confirmar com um toque em vez de digitar.
-- Só para quem pode operar a tarefa (motorista dela ou gestão da empresa).
CREATE OR REPLACE FUNCTION public.sugerir_recebedores(p_entrega_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.entregas%ROWTYPE;
BEGIN
  SELECT * INTO e FROM public.entregas WHERE id = p_entrega_id;
  IF auth.uid() IS NULL OR NOT FOUND OR e.cliente_endereco_id IS NULL
     OR public.fn_usuario_pode_operar_motorista(e.empresa_id, e.motorista_id) IS NOT TRUE THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object('tipo', x.tipo, 'nome', x.nome) ORDER BY x.ultimo DESC)
    FROM (
      SELECT c.recebedor_tipo AS tipo, max(c.recebedor_nome) AS nome, max(c.concluida_em) AS ultimo
        FROM public.entrega_comprovantes c
        JOIN public.entregas o ON o.id = c.entrega_id
       WHERE o.empresa_id = e.empresa_id AND o.cliente_endereco_id = e.cliente_endereco_id
         AND c.recebedor_tipo <> 'tentativa_falha' AND nullif(btrim(c.recebedor_nome), '') IS NOT NULL
       GROUP BY c.recebedor_tipo, lower(btrim(c.recebedor_nome))
       ORDER BY max(c.concluida_em) DESC
       LIMIT 5
    ) x), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.sugerir_recebedores(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sugerir_recebedores(uuid) TO authenticated;
