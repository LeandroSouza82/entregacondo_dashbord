-- Preserve token, expiry, issuer and private-media validation. Only add the reason for this failed attendance.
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
  'concluida_em',cp.concluida_em,'duracao_segundos',cp.duracao_segundos,
  'foto_url',s.foto_url,'assinatura_url',s.assinatura_url,'expira_em',s.expires_at,'servidor_em',now()) INTO result
 FROM ec_private.receipt_shares s
 JOIN public.entrega_comprovantes cp ON cp.entrega_id=s.entrega_id AND cp.empresa_id=s.empresa_id
 JOIN public.entregas e ON e.id=cp.entrega_id AND e.empresa_id=cp.empresa_id AND e.status IN ('entregue','tentativa_falha')
 JOIN public.empresas c ON c.id=s.empresa_id AND c.ativa
 LEFT JOIN public.clientes_enderecos a ON a.id=e.cliente_endereco_id AND a.empresa_id=e.empresa_id
 WHERE s.token_hash=sha256(convert_to(p_token,'UTF8')) AND s.expires_at>now()
  AND public.fn_usuario_e_gestor_empresa(s.empresa_id,s.criado_por) IS TRUE
  AND (cp.foto_path IS NULL AND s.foto_url IS NULL OR ec_private.receipt_url_matches(s.foto_url,cp.foto_path))
  AND (cp.assinatura_path IS NULL AND s.assinatura_url IS NULL OR ec_private.receipt_url_matches(s.assinatura_url,cp.assinatura_path));
 RETURN COALESCE(result,'{"sucesso":false}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.obter_comprovante_compartilhado(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.obter_comprovante_compartilhado(text) TO anon,authenticated;

