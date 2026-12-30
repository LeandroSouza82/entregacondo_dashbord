-- Decisão da gestão sobre uma entrega que não deu certo: tentar de novo ou cancelar.
-- Fica em tabela própria: a entrega original e o relatório do que aconteceu não mudam.
CREATE TABLE IF NOT EXISTS public.ocorrencias_resolvidas (
  entrega_id uuid PRIMARY KEY REFERENCES public.entregas(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  resolucao text NOT NULL CHECK (resolucao IN ('nova_tentativa', 'cancelada')),
  nova_entrega_id uuid UNIQUE REFERENCES public.entregas(id) ON DELETE SET NULL,
  resolvida_em timestamptz NOT NULL DEFAULT now(),
  CHECK (resolucao = 'nova_tentativa' OR nova_entrega_id IS NULL)
);
CREATE INDEX IF NOT EXISTS ocorrencias_resolvidas_empresa_idx ON public.ocorrencias_resolvidas(empresa_id);
ALTER TABLE public.ocorrencias_resolvidas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ocorrencias_resolvidas FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ocorrencias_resolvidas TO authenticated;
DROP POLICY IF EXISTS "Gestao le ocorrencias resolvidas" ON public.ocorrencias_resolvidas;
CREATE POLICY "Gestao le ocorrencias resolvidas" ON public.ocorrencias_resolvidas FOR SELECT TO authenticated
  USING (public.fn_usuario_e_gestor_empresa(empresa_id, (SELECT auth.uid())));

-- Trava a entrega e confirma: é da empresa do gestor, deu problema e ainda não foi resolvida.
CREATE OR REPLACE FUNCTION ec_private.travar_ocorrencia_aberta(p_entrega_id uuid)
RETURNS public.entregas LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.entregas%ROWTYPE;
BEGIN
  SELECT * INTO e FROM public.entregas WHERE id = p_entrega_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(e.empresa_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para esta entrega.' USING ERRCODE = '42501';
  END IF;
  IF e.status <> 'tentativa_falha' THEN
    RAISE EXCEPTION 'Esta entrega não está com problema.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ocorrencias_resolvidas WHERE entrega_id = e.id) THEN
    RAISE EXCEPTION 'Este problema já foi resolvido.' USING ERRCODE = 'P0001';
  END IF;
  RETURN e;
END $$;
REVOKE ALL ON FUNCTION ec_private.travar_ocorrencia_aberta(uuid) FROM PUBLIC, anon, authenticated;

-- Cria um pedido novo, igual ao que falhou, e envia para o motorista aceitar.
CREATE OR REPLACE FUNCTION public.tentar_entrega_novamente(p_entrega_id uuid, p_motorista_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.entregas%ROWTYPE; a public.clientes_enderecos%ROWTYPE; nova uuid := gen_random_uuid(); r jsonb;
BEGIN
  e := ec_private.travar_ocorrencia_aberta(p_entrega_id);
  SELECT * INTO a FROM public.clientes_enderecos WHERE id = e.cliente_endereco_id;
  r := public.enviar_pedidos_motorista(jsonb_build_object(
    'empresa_id', e.empresa_id, 'motorista_id', p_motorista_id, 'idempotency_key', 'nova-tentativa:' || e.id,
    'ordem_paradas_json', jsonb_build_array(jsonb_build_object(
      'sequencia', 1, 'id', nova, 'cliente_endereco_id', e.cliente_endereco_id, 'destinatario', e.destinatario_nome,
      'nome_local', a.nome_identificador, 'endereco_formatado', a.endereco_completo, 'tipo_tarefa', e.tipo_tarefa,
      'coordenadas', jsonb_build_object('lat', a.latitude, 'lng', a.longitude))),
    'paradas', jsonb_build_array(jsonb_build_object(
      'id', nova, 'cliente_endereco_id', e.cliente_endereco_id, 'ordem_na_rota', 1, 'codigo_rastreio', '',
      'destinatario_nome', e.destinatario_nome, 'unidade_apartamento', e.unidade_apartamento,
      'destinatario_telefone', COALESCE(NULLIF(a.whatsapp_cliente, ''), e.destinatario_telefone),
      'tipo_tarefa', e.tipo_tarefa, 'descricao_outro', e.descricao_outro, 'prioridade', e.prioridade,
      'peso_kg', e.peso_kg, 'volumes_qtd', e.volumes_qtd, 'observacoes_gestor', e.observacoes_gestor))));
  IF (r->>'sucesso')::boolean IS NOT TRUE THEN RETURN r; END IF;
  INSERT INTO public.ocorrencias_resolvidas(entrega_id, empresa_id, resolucao, nova_entrega_id)
  VALUES (e.id, e.empresa_id, 'nova_tentativa', nova);
  RETURN jsonb_build_object('sucesso', true, 'nova_entrega_id', nova);
END $$;

-- A nova tentativa saiu junto com outras paradas, montada na tela Nova rota.
CREATE OR REPLACE FUNCTION public.vincular_nova_tentativa(p_entrega_id uuid, p_nova_entrega_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.entregas%ROWTYPE;
BEGIN
  e := ec_private.travar_ocorrencia_aberta(p_entrega_id);
  IF NOT EXISTS (SELECT 1 FROM public.entregas n WHERE n.id = p_nova_entrega_id AND n.empresa_id = e.empresa_id AND n.id <> e.id) THEN
    RAISE EXCEPTION 'A nova entrega não é desta empresa.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.ocorrencias_resolvidas(entrega_id, empresa_id, resolucao, nova_entrega_id)
  VALUES (e.id, e.empresa_id, 'nova_tentativa', p_nova_entrega_id);
  RETURN jsonb_build_object('sucesso', true);
END $$;

CREATE OR REPLACE FUNCTION public.cancelar_entrega_com_problema(p_entrega_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.entregas%ROWTYPE;
BEGIN
  e := ec_private.travar_ocorrencia_aberta(p_entrega_id);
  INSERT INTO public.ocorrencias_resolvidas(entrega_id, empresa_id, resolucao) VALUES (e.id, e.empresa_id, 'cancelada');
  RETURN jsonb_build_object('sucesso', true);
END $$;

REVOKE ALL ON FUNCTION public.tentar_entrega_novamente(uuid, uuid), public.vincular_nova_tentativa(uuid, uuid), public.cancelar_entrega_com_problema(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tentar_entrega_novamente(uuid, uuid), public.vincular_nova_tentativa(uuid, uuid), public.cancelar_entrega_com_problema(uuid) TO authenticated;
