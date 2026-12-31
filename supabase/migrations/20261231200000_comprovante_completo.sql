-- O link do cliente passa a mostrar chegada, código do pedido, primeiro nome do motorista e local da confirmação.
CREATE OR REPLACE FUNCTION public.obter_comprovante_compartilhado(p_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RETURN '{"sucesso":false}'::jsonb; END IF;
 SELECT jsonb_build_object('sucesso',true,'entrega_id',cp.entrega_id,'destinatario_nome',e.destinatario_nome,
  'endereco',COALESCE(to_jsonb(e)->>'endereco',a.endereco_completo),'empresa_nome',c.nome,'tipo_tarefa',e.tipo_tarefa,
  'recebedor_tipo',cp.recebedor_tipo,'recebedor_nome',cp.recebedor_nome,'observacao',cp.observacao,
  'motivo_falha',CASE WHEN cp.recebedor_tipo='tentativa_falha' THEN (
   SELECT NULLIF(btrim(h.motivo_falha),'') FROM public.historico_atendimentos h
   WHERE h.entrega_id=cp.entrega_id AND h.sucesso=false
   ORDER BY h.data_hora_conclusao DESC,h.id DESC LIMIT 1) END,
  'chegada_em',cp.chegada_em,'concluida_em',cp.concluida_em,'duracao_segundos',cp.duracao_segundos,
  'codigo_rastreio',e.codigo_rastreio,'latitude',cp.latitude,'longitude',cp.longitude,
  -- O cliente vê só o primeiro nome do motorista.
  'motorista_nome',NULLIF(split_part(btrim(m.nome),' ',1),''),
  'foto_url',s.foto_url,'assinatura_url',s.assinatura_url,'expira_em',s.expires_at,'servidor_em',now()) INTO result
 FROM ec_private.receipt_shares s
 JOIN public.entrega_comprovantes cp ON cp.entrega_id=s.entrega_id AND cp.empresa_id=s.empresa_id
 JOIN public.entregas e ON e.id=cp.entrega_id AND e.empresa_id=cp.empresa_id AND e.status IN ('entregue','tentativa_falha')
 JOIN public.empresas c ON c.id=s.empresa_id AND c.ativa
 LEFT JOIN public.clientes_enderecos a ON a.id=e.cliente_endereco_id AND a.empresa_id=e.empresa_id
 LEFT JOIN public.motoristas m ON m.id=e.motorista_id AND m.empresa_id=e.empresa_id
 WHERE s.token_hash=sha256(convert_to(p_token,'UTF8')) AND s.expires_at>now()
  AND EXISTS(SELECT 1 FROM public.empresa_membros gm WHERE gm.empresa_id=s.empresa_id
   AND gm.user_id=s.criado_por AND gm.papel IN ('admin','gestor') AND gm.status='aprovado')
  AND (cp.foto_path IS NULL AND s.foto_url IS NULL OR ec_private.receipt_url_matches(s.foto_url,cp.foto_path))
  AND (cp.assinatura_path IS NULL AND s.assinatura_url IS NULL OR ec_private.receipt_url_matches(s.assinatura_url,cp.assinatura_path));
 RETURN COALESCE(result,'{"sucesso":false}'::jsonb);
END $$;
