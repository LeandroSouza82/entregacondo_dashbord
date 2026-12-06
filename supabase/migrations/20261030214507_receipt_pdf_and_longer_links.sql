-- Existing shares retain their original deadlines. New shares are limited to 30 days and to private-media expiry.
-- Read the signed media deadline so legacy clients cannot create links outliving their images.
CREATE OR REPLACE FUNCTION ec_private.receipt_media_expiry(p_url text) RETURNS timestamptz
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE payload text; claims jsonb; seconds numeric;
BEGIN
 IF p_url IS NULL THEN RETURN NULL; END IF;
 payload:=split_part(split_part(p_url,'?token=',2),'.',2);
 payload:=translate(payload,'-_','+/');
 payload:=rpad(payload,length(payload)+(4-length(payload)%4)%4,'=');
 claims:=convert_from(decode(payload,'base64'),'UTF8')::jsonb;
 seconds:=(claims->>'exp')::numeric;
 IF seconds IS NULL OR seconds<=0 OR seconds>253402300799 THEN RETURN NULL; END IF;
 RETURN to_timestamp(seconds::double precision);
EXCEPTION WHEN data_exception THEN RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ec_private.receipt_media_expiry(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.criar_compartilhamento_comprovante(
 p_entrega_id uuid,p_token text,p_foto_url text DEFAULT NULL,p_assinatura_url text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cp public.entrega_comprovantes%ROWTYPE; e public.entregas%ROWTYPE; expires timestamptz; media_expires timestamptz; media_url text;
BEGIN
 SELECT * INTO cp FROM public.entrega_comprovantes WHERE entrega_id=p_entrega_id FOR UPDATE;
 IF auth.uid() IS NULL OR NOT FOUND OR public.fn_usuario_e_gestor_empresa(cp.empresa_id,auth.uid()) IS NOT TRUE THEN
  RAISE EXCEPTION 'Apenas a gestão da empresa pode compartilhar este comprovante.' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM public.entregas WHERE id=cp.entrega_id AND empresa_id=cp.empresa_id;
 IF NOT FOUND OR public.fn_usuario_pode_operar_motorista(e.empresa_id,e.motorista_id) IS NOT TRUE
  OR e.status NOT IN ('entregue','tentativa_falha') THEN
  RAISE EXCEPTION 'Comprovante indisponível para compartilhamento.' USING ERRCODE='42501'; END IF;
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Token inválido.'; END IF;
 IF (cp.foto_path IS NULL AND p_foto_url IS NOT NULL) OR (cp.foto_path IS NOT NULL AND NOT ec_private.receipt_url_matches(p_foto_url,cp.foto_path))
  OR (cp.assinatura_path IS NULL AND p_assinatura_url IS NOT NULL) OR (cp.assinatura_path IS NOT NULL AND NOT ec_private.receipt_url_matches(p_assinatura_url,cp.assinatura_path)) THEN
  RAISE EXCEPTION 'Gere as imagens temporárias deste comprovante antes de compartilhar.'; END IF;
 expires:=clock_timestamp()+interval '30 days';
 FOREACH media_url IN ARRAY ARRAY[p_foto_url,p_assinatura_url] LOOP
  IF media_url IS NOT NULL THEN
   media_expires:=ec_private.receipt_media_expiry(media_url);
   IF media_expires IS NULL THEN RAISE EXCEPTION 'Gere novamente as imagens temporárias do comprovante.'; END IF;
   expires:=LEAST(expires,media_expires-interval '5 minutes');
  END IF;
 END LOOP;
 IF expires<=clock_timestamp() THEN RAISE EXCEPTION 'As imagens expiraram. Gere um novo compartilhamento.'; END IF;
 INSERT INTO ec_private.receipt_shares(entrega_id,empresa_id,criado_por,token_hash,expires_at,foto_url,assinatura_url)
 VALUES(cp.entrega_id,cp.empresa_id,auth.uid(),sha256(convert_to(p_token,'UTF8')),expires,p_foto_url,p_assinatura_url)
 ON CONFLICT(entrega_id) DO UPDATE SET criado_por=EXCLUDED.criado_por,token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at,
 foto_url=EXCLUDED.foto_url,assinatura_url=EXCLUDED.assinatura_url;
 RETURN jsonb_build_object('sucesso',true,'expira_em',expires,'servidor_em',clock_timestamp());
END $$;
REVOKE ALL ON FUNCTION public.criar_compartilhamento_comprovante(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.criar_compartilhamento_comprovante(uuid,text,text,text) TO authenticated;

