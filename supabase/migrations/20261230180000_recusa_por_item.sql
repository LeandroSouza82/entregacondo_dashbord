-- Recusa do veículo por item (foto da frente, CRLV, dados...) e volta automática para análise.
-- itens_recusados: o que ainda falta corrigir. Ex.: {"frente": "Escura ou borrada"}. Vazio = recusa geral ou nada pendente.
ALTER TABLE public.veiculos_motoristas ADD COLUMN IF NOT EXISTS itens_recusados jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.veiculos_motoristas DROP CONSTRAINT IF EXISTS veiculos_itens_recusados_objeto;
ALTER TABLE public.veiculos_motoristas ADD CONSTRAINT veiculos_itens_recusados_objeto CHECK (jsonb_typeof(itens_recusados) = 'object');

-- Salvar os dados corrige só o item "dados": se ainda faltam fotos, o veículo continua recusado.
CREATE OR REPLACE FUNCTION ec_private.conferir_itens_recusados() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status_analise = 'rejeitado' THEN RETURN NEW; END IF;
  IF OLD.status_analise = 'rejeitado' AND NEW.status_analise = 'pendente'
    AND NEW.itens_recusados = OLD.itens_recusados AND OLD.itens_recusados - 'dados' <> '{}'::jsonb THEN
    NEW.status_analise := 'rejeitado';
    NEW.motivo_rejeicao := OLD.motivo_rejeicao;
    NEW.itens_recusados := OLD.itens_recusados - 'dados';
  ELSE
    NEW.itens_recusados := '{}'::jsonb;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ec_private.conferir_itens_recusados() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS conferir_itens_recusados ON public.veiculos_motoristas;
CREATE TRIGGER conferir_itens_recusados BEFORE UPDATE OF status_analise, itens_recusados ON public.veiculos_motoristas
  FOR EACH ROW EXECUTE FUNCTION ec_private.conferir_itens_recusados();

-- Foto ou documento novo resolve o próprio item. Sem mais nada pendente, volta para a análise da gestão.
CREATE OR REPLACE FUNCTION ec_private.receber_correcao_veiculo() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.veiculos_motoristas%ROWTYPE; faltam jsonb;
BEGIN
  SELECT * INTO v FROM public.veiculos_motoristas WHERE id = NEW.veiculo_id AND status_analise = 'rejeitado' FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  faltam := v.itens_recusados - COALESCE(NEW.angulo_foto, NEW.tipo_documento)::text;
  IF faltam = '{}'::jsonb THEN
    UPDATE public.veiculos_motoristas SET status_analise = 'pendente', motivo_rejeicao = NULL, itens_recusados = faltam WHERE id = v.id;
    UPDATE public.veiculos_documentos SET status_analise = 'pendente', motivo_rejeicao = NULL WHERE veiculo_id = v.id AND status_analise = 'rejeitado';
  ELSE
    UPDATE public.veiculos_motoristas SET itens_recusados = faltam WHERE id = v.id;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ec_private.receber_correcao_veiculo() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS receber_correcao_veiculo ON public.veiculos_documentos;
CREATE TRIGGER receber_correcao_veiculo AFTER INSERT ON public.veiculos_documentos
  FOR EACH ROW EXECUTE FUNCTION ec_private.receber_correcao_veiculo();

-- A gestão recusa dizendo o que corrigir. Permissão, revisão e auditoria continuam em analisar_veiculo_motorista.
CREATE OR REPLACE FUNCTION public.recusar_veiculo_motorista(p_veiculo_id uuid, p_revisao_esperada integer, p_itens jsonb, p_observacao text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  itens jsonb := COALESCE(p_itens, '{}'::jsonb); obs text := NULLIF(btrim(COALESCE(p_observacao, '')), ''); motivo text; r jsonb;
BEGIN
  IF jsonb_typeof(itens) <> 'object' OR length(obs) > 500 OR EXISTS (
    SELECT 1 FROM jsonb_each(itens) e
    WHERE e.key NOT IN ('frente', 'lado_direito', 'lado_esquerdo', 'traseira', 'crlv', 'dados')
      OR jsonb_typeof(e.value) <> 'string' OR length(btrim(e.value #>> '{}')) NOT BETWEEN 3 AND 120) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ITENS_INVALIDOS', 'mensagem', 'Confira os itens marcados para correção.');
  END IF;
  SELECT string_agg(n.nome || ': ' || lower(left(btrim(itens->>n.chave), 1)) || substr(btrim(itens->>n.chave), 2) || '.', ' ' ORDER BY n.ordem) INTO motivo
  FROM (VALUES (1, 'frente', 'Foto da frente'), (2, 'lado_direito', 'Foto do lado direito'), (3, 'lado_esquerdo', 'Foto do lado esquerdo'),
    (4, 'traseira', 'Foto da traseira'), (5, 'crlv', 'Documento (CRLV)'), (6, 'dados', 'Dados do veículo')) n(ordem, chave, nome)
  WHERE itens ? n.chave;
  motivo := concat_ws(' ', motivo, obs);
  r := public.analisar_veiculo_motorista(p_veiculo_id, false, p_revisao_esperada, motivo);
  IF (r->>'sucesso')::boolean IS NOT TRUE THEN RETURN r; END IF;
  UPDATE public.veiculos_motoristas SET itens_recusados = itens WHERE id = p_veiculo_id;
  -- Só o que foi marcado fica recusado; o resto continua valendo.
  UPDATE public.veiculos_documentos d SET
    status_analise = CASE WHEN itens ? COALESCE(d.angulo_foto, d.tipo_documento)::text THEN 'rejeitado' ELSE 'pendente' END,
    motivo_rejeicao = itens ->> COALESCE(d.angulo_foto, d.tipo_documento)::text
  WHERE d.veiculo_id = p_veiculo_id;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.recusar_veiculo_motorista(uuid, integer, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recusar_veiculo_motorista(uuid, integer, jsonb, text) TO authenticated;

-- Quem já tinha trocado fotos depois da recusa estava preso em "rejeitado": volta para a análise.
WITH presos AS (
  UPDATE public.veiculos_motoristas v SET status_analise = 'pendente', motivo_rejeicao = NULL
  WHERE v.status_analise = 'rejeitado' AND v.itens_recusados = '{}'::jsonb
    AND EXISTS (SELECT 1 FROM public.veiculos_documentos d WHERE d.veiculo_id = v.id AND d.created_at > v.analisado_em)
  RETURNING v.id)
UPDATE public.veiculos_documentos d SET status_analise = 'pendente', motivo_rejeicao = NULL
FROM presos WHERE d.veiculo_id = presos.id AND d.status_analise = 'rejeitado';
