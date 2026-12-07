-- Cota diária do cálculo pelas ruas (OpenRouteService, plano gratuito).
-- O plano gratuito não tem cartão nem cobrança: ao passar do limite ele só recusa.
-- Mesmo assim o sistema para ANTES do limite (margem de segurança) e o painel
-- volta para a estimativa em linha reta até o dia seguinte (UTC).

CREATE TABLE IF NOT EXISTS ec_private.cota_rotas (
    dia date NOT NULL,
    servico text NOT NULL CHECK (servico IN ('matriz', 'trajeto')),
    usadas integer NOT NULL DEFAULT 0 CHECK (usadas >= 0),
    PRIMARY KEY (dia, servico)
);
ALTER TABLE ec_private.cota_rotas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ec_private.cota_rotas FROM PUBLIC, anon, authenticated;

-- Reserva 1 chamada. Retorna FALSE quando o limite do dia já foi atingido.
-- Limites: matriz 400/dia (ORS gratuito: 500), trajeto 1600/dia (ORS gratuito: 2000).
CREATE OR REPLACE FUNCTION public.reservar_cota_rotas(p_servico text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE limite integer; hoje date := (now() AT TIME ZONE 'UTC')::date; reservado integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Operação exclusiva do servidor.' USING ERRCODE = '42501';
  END IF;
  limite := CASE p_servico WHEN 'matriz' THEN 400 WHEN 'trajeto' THEN 1600 END;
  IF limite IS NULL THEN RETURN FALSE; END IF;
  INSERT INTO ec_private.cota_rotas AS c (dia, servico, usadas) VALUES (hoje, p_servico, 1)
  ON CONFLICT (dia, servico) DO UPDATE SET usadas = c.usadas + 1 WHERE c.usadas < limite
  RETURNING usadas INTO reservado;
  DELETE FROM ec_private.cota_rotas WHERE dia < hoje - 30;
  RETURN reservado IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.reservar_cota_rotas(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_cota_rotas(text) TO service_role;
