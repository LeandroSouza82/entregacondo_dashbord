-- Rota finalizada sem internet: vale a hora do toque, como no início. As conferências continuam todas em concluir_rota.
CREATE OR REPLACE FUNCTION public.concluir_rota_em(p_rota_id uuid,p_concluida_em timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
  r:=public.concluir_rota(p_rota_id);
  -- Relógio errado no celular nunca passa do agora nem de antes do início da rota.
  IF r->>'codigo'='ROTA_CONCLUIDA' AND p_concluida_em IS NOT NULL THEN
    UPDATE public.rotas_planejadas SET concluida_em=GREATEST(COALESCE(iniciada_em,created_at),LEAST(p_concluida_em,now())) WHERE id=p_rota_id;
  END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.concluir_rota_em(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.concluir_rota_em(uuid,timestamptz) TO authenticated;

-- A gestão cancelou um pedido já aceito: o celular do motorista toca mesmo com o aplicativo fechado.
CREATE OR REPLACE FUNCTION ec_private.avisar_cancelamento(p_entrega uuid,p_rota uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  INSERT INTO public.push_envios(empresa_id,user_id,dispositivo_id,rota_id,evento,tipo,quantidade)
  SELECT r.empresa_id,m.user_id,d.id,r.id,'cancelado:'||p_entrega::text,'pedido_cancelado',1
  FROM public.rotas_planejadas r JOIN public.motoristas m ON m.id=r.motorista_id AND m.empresa_id=r.empresa_id AND m.ativo
  JOIN public.push_dispositivos d ON d.user_id=m.user_id AND d.empresa_id=r.empresa_id AND d.ativo AND d.token IS NOT NULL
  JOIN public.empresa_membros em ON em.empresa_id=r.empresa_id AND em.user_id=m.user_id AND em.motorista_id=m.id AND em.papel='motorista' AND em.status='aprovado'
  WHERE r.id=p_rota ON CONFLICT(evento,dispositivo_id) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION ec_private.avisar_cancelamento(uuid,uuid) FROM PUBLIC,anon,authenticated;

ALTER TABLE public.push_envios DROP CONSTRAINT push_envios_tipo_check;
ALTER TABLE public.push_envios ADD CONSTRAINT push_envios_tipo_check CHECK(tipo IN ('nova_rota','nova_coleta','pedido_cancelado'));

CREATE OR REPLACE FUNCTION public.reivindicar_push_envios(p_limite int DEFAULT 10)
RETURNS TABLE(id uuid,claim_token uuid,token text,rota_id uuid,tipo text,quantidade int,expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.push_envios j SET status=CASE WHEN j.expires_at<=now() THEN 'expirado' ELSE 'cancelado' END,claim_token=NULL,lease_expires_at=NULL
 WHERE j.status IN ('pendente','processando') AND (j.expires_at<=now() OR NOT EXISTS(
 SELECT 1 FROM public.push_dispositivos d JOIN public.rotas_planejadas r ON r.id=j.rota_id AND r.empresa_id=j.empresa_id
 JOIN public.motoristas m ON m.id=r.motorista_id AND m.empresa_id=r.empresa_id AND m.user_id=j.user_id AND m.ativo
 JOIN public.empresas e ON e.id=r.empresa_id AND e.ativa
 JOIN public.empresa_membros em ON em.empresa_id=r.empresa_id AND em.user_id=m.user_id AND em.motorista_id=m.id AND em.status='aprovado' AND em.papel='motorista'
 WHERE d.id=j.dispositivo_id AND d.user_id=j.user_id AND d.empresa_id=j.empresa_id AND d.ativo AND d.token IS NOT NULL AND (r.status IN ('planejada','em_execucao') OR j.tipo='pedido_cancelado')));
 RETURN QUERY WITH chosen AS (
 SELECT j.id FROM public.push_envios j WHERE (j.status='pendente' OR (j.status='processando' AND j.lease_expires_at<now())) AND j.proxima_tentativa<=now() AND j.tentativas<8
 ORDER BY j.created_at,j.id FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(COALESCE(p_limite,10),25))
 ), claimed AS (
 UPDATE public.push_envios j SET status='processando',claim_token=gen_random_uuid(),lease_expires_at=now()+interval '2 minutes',tentativas=j.tentativas+1,
 token_enviado=d.token FROM chosen c,public.push_dispositivos d WHERE j.id=c.id AND d.id=j.dispositivo_id RETURNING j.*
 ) SELECT c.id,c.claim_token,c.token_enviado,c.rota_id,c.tipo,c.quantidade,c.expires_at FROM claimed c;
END $$;

CREATE OR REPLACE FUNCTION public.cancelar_pedido_com_motorista(p_entrega_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.entregas%ROWTYPE; com_ele boolean; aceito boolean; rota uuid;
BEGIN
  SELECT * INTO e FROM public.entregas WHERE id=p_entrega_id;
  IF NOT FOUND OR auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(e.empresa_id,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para esta entrega.' USING ERRCODE='42501'; END IF;
  -- Mesma trava do aceite e da retirada: os dois não acontecem ao mesmo tempo.
  PERFORM pg_advisory_xact_lock(hashtextextended(e.empresa_id::text||':'||e.motorista_id::text,0));
  SELECT * INTO e FROM public.entregas WHERE id=p_entrega_id FOR UPDATE;
  IF e.status='cancelada' THEN RETURN jsonb_build_object('sucesso',true); END IF;
  IF e.status NOT IN ('pendente','atribuida','em_transito') THEN RAISE EXCEPTION 'Este pedido já foi finalizado. Atualize a lista.' USING ERRCODE='P0001'; END IF;
  IF e.chegada_em IS NOT NULL THEN RAISE EXCEPTION 'O motorista já chegou neste endereço. Fale com ele antes de cancelar.' USING ERRCODE='P0001'; END IF;
  IF EXISTS(SELECT 1 FROM public.entregas x WHERE x.coleta_origem_id=e.id AND x.empresa_id=e.empresa_id AND x.status NOT IN ('entregue','tentativa_falha','cancelada')) THEN
    RAISE EXCEPTION 'Há uma entrega esperando esta coleta. Cancele a entrega primeiro.' USING ERRCODE='P0001'; END IF;
  SELECT COALESCE(bool_and(etapa='liberado'),true),COALESCE(bool_and(etapa<>'ofertado'),true) INTO com_ele,aceito FROM public.pedidos_fluxo WHERE entrega_id=e.id;
  rota:=e.rota_id;
  UPDATE public.pedidos_fluxo SET etapa='liberado' WHERE entrega_id=e.id AND etapa<>'liberado';
  -- Pacote que já está com o motorista continua visível na rota dele, como cancelado.
  UPDATE public.entregas SET status='cancelada',rota_id=CASE WHEN com_ele THEN rota_id END,updated_at=now() WHERE id=e.id;
  IF rota IS NOT NULL THEN PERFORM ec_private.reorganizar_rota(rota); END IF;
  -- Pedido que ele nem aceitou só some da lista; não há o que avisar.
  IF rota IS NOT NULL AND aceito THEN PERFORM ec_private.avisar_cancelamento(e.id,rota); END IF;
  RETURN jsonb_build_object('sucesso',true);
END $$;

-- O painel vê na hora quando o motorista aceita.
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime')
    AND NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='pedidos_fluxo') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pedidos_fluxo;
  END IF;
END $$;
