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
