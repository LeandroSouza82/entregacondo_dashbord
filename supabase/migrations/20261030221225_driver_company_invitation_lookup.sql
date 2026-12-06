-- The invitation only identifies a company. All registration/vehicle approval remains mandatory.
CREATE OR REPLACE FUNCTION public.consultar_convite_motorista(p_codigo_convite text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE company_name text; matches bigint;
BEGIN
 IF p_codigo_convite IS NULL OR length(btrim(p_codigo_convite)) NOT BETWEEN 1 AND 50
  OR p_codigo_convite ~ '[[:cntrl:]]' THEN RETURN '{"sucesso":false}'::jsonb; END IF;
 SELECT count(*),min(c.nome) INTO matches,company_name FROM public.empresas c
 WHERE upper(btrim(c.codigo_convite))=upper(btrim(p_codigo_convite)) AND c.ativa;
 IF matches<>1 THEN RETURN '{"sucesso":false}'::jsonb; END IF;
 RETURN jsonb_build_object('sucesso',true,'empresa_nome',company_name);
END $$;
REVOKE ALL ON FUNCTION public.consultar_convite_motorista(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consultar_convite_motorista(text) TO anon,authenticated;
