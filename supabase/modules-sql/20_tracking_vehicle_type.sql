-- Link do cliente mostra o tipo de veículo (moto, carro ou caminhão) para desenhar o ícone.
-- Só a categoria: nada de placa, modelo ou nome do motorista.
CREATE OR REPLACE FUNCTION public.obter_acompanhamento_cliente(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE t ec_private.customer_tracking%ROWTYPE; result jsonb;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
 SELECT * INTO t FROM ec_private.customer_tracking WHERE token_hash=sha256(convert_to(p_token,'UTF8'));
 IF NOT FOUND THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
 IF t.expires_at<=now() OR ec_private.tracking_active(t.entrega_id,t.rota_id,t.motorista_id) IS NOT TRUE
 OR NOT EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=t.entrega_id AND e.cliente_endereco_id=t.cliente_endereco_id AND e.destinatario_telefone=t.recipient_phone) THEN
  RETURN jsonb_build_object('estado','encerrado'); END IF;
 SELECT jsonb_build_object('estado','ativo','empresa',c.nome,'tipo_tarefa',e.tipo_tarefa,
  'destino',jsonb_build_object('latitude',a.latitude,'longitude',a.longitude),
  'posicao',CASE WHEN t.observed_at IS NULL THEN NULL ELSE jsonb_build_object('latitude',t.latitude,'longitude',t.longitude) END,
  'atualizada_em',t.observed_at,'previsao_chegada_em',t.eta_at,'previsao_atualizada_em',t.eta_observed_at,'servidor_em',now(),
  'veiculo_tipo',(SELECT CASE WHEN lower(coalesce(m.veiculo_tipo,'')) ~ '(caminh|vuc|truck)' THEN 'caminhao'
                              WHEN lower(coalesce(m.veiculo_tipo,'')) ~ '(carro|van|utilit|fiorino|auto)' THEN 'carro'
                              ELSE 'moto' END FROM public.motoristas m WHERE m.id=t.motorista_id))
 INTO result FROM public.entregas e JOIN public.empresas c ON c.id=e.empresa_id
 JOIN public.clientes_enderecos a ON a.id=e.cliente_endereco_id AND a.empresa_id=e.empresa_id WHERE e.id=t.entrega_id;
 RETURN COALESCE(result,jsonb_build_object('estado','indisponivel'));
END $$;
