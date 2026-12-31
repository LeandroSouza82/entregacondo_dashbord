-- Motorista volta a ficar livre quando a rota some antes de ser iniciada.
CREATE OR REPLACE FUNCTION ec_private.reorganizar_rota(p_rota uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.rotas_planejadas%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.rotas_planejadas WHERE id=p_rota FOR UPDATE;
  IF NOT FOUND OR r.status NOT IN ('planejada','em_execucao') THEN RETURN; END IF;
  UPDATE public.entregas e SET ordem_na_rota=x.pos
    FROM (SELECT id,row_number() OVER(ORDER BY ordem_na_rota NULLS LAST,id)::integer pos FROM public.entregas WHERE rota_id=p_rota) x
    WHERE e.id=x.id AND e.ordem_na_rota IS DISTINCT FROM x.pos;
  UPDATE public.rotas_planejadas SET metricas_fonte=NULL,metricas_atualizadas_em=NULL,ordem_paradas_json=(
    SELECT COALESCE(jsonb_agg(to_jsonb(e)||jsonb_build_object('sequencia',e.ordem_na_rota,'destinatario',e.destinatario_nome,
      'nome_local',c.nome_identificador,'endereco_formatado',c.endereco_completo,
      'coordenadas',jsonb_build_object('lat',c.latitude,'lng',c.longitude)) ORDER BY e.ordem_na_rota,e.id),'[]'::jsonb)
    FROM public.entregas e JOIN public.clientes_enderecos c ON c.id=e.cliente_endereco_id AND c.empresa_id=e.empresa_id WHERE e.rota_id=p_rota
  ) WHERE id=p_rota;
  IF EXISTS(SELECT 1 FROM public.entregas WHERE rota_id=p_rota) AND (r.status='em_execucao'
    OR EXISTS(SELECT 1 FROM public.entregas WHERE rota_id=p_rota AND status NOT IN ('entregue','tentativa_falha','cancelada'))) THEN RETURN; END IF;
  UPDATE public.rotas_planejadas SET status='concluida',concluida_em=CASE WHEN r.status='em_execucao' THEN now() END WHERE id=p_rota;
  -- O envio já marca o motorista como "em rota". Sem mais nenhuma rota, ele fica livre, mesmo que nunca tenha iniciado.
  IF NOT EXISTS(SELECT 1 FROM public.rotas_planejadas WHERE motorista_id=r.motorista_id
      AND (status='em_execucao' OR (r.status='planejada' AND status='planejada'))) THEN
    UPDATE public.motoristas SET status='disponivel',updated_at=now()
      WHERE id=r.motorista_id AND (r.status='em_execucao' OR status='em_rota');
  END IF;
END $$;
REVOKE ALL ON FUNCTION ec_private.reorganizar_rota(uuid) FROM PUBLIC,anon,authenticated;

-- Corrige quem ficou "em rota" sem nenhuma rota aberta.
UPDATE public.motoristas m SET status='disponivel',updated_at=now()
  WHERE m.status='em_rota' AND NOT EXISTS(SELECT 1 FROM public.rotas_planejadas r
    WHERE r.motorista_id=m.id AND r.status IN ('planejada','em_execucao'));
