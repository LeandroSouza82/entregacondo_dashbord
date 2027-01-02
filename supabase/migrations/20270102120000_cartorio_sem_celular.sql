-- O celular do condomínio não fica mais guardado no cadastro do cartório.
-- Bancos criados com a lista antiga de tipos passam a aceitar o cartório.
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.clientes_enderecos'::regclass AND conname='clientes_enderecos_tipo_local_check') THEN
    ALTER TABLE public.clientes_enderecos DROP CONSTRAINT clientes_enderecos_tipo_local_check,
      ADD CONSTRAINT clientes_enderecos_tipo_local_check CHECK (tipo_local IN ('condominio_horizontal', 'edificio_vertical', 'comercial', 'casa_rua', 'cartorio'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION ec_private.lembrar_contato_da_entrega()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.cliente_endereco_id IS NULL OR coalesce(NEW.destinatario_telefone,'') !~ '^[1-9][0-9]{9,14}$' THEN RETURN NEW; END IF;
  -- O cartório atende todos os condomínios: o celular de um não pode ficar no cadastro dele.
  IF EXISTS(SELECT 1 FROM public.clientes_enderecos WHERE id = NEW.cliente_endereco_id AND tipo_local = 'cartorio') THEN RETURN NEW; END IF;
  INSERT INTO public.clientes_contatos(empresa_id, cliente_endereco_id, telefone, vezes_usado, ultimo_uso_em)
  SELECT a.empresa_id, a.id, NEW.destinatario_telefone, 1, now()
    FROM public.clientes_enderecos a WHERE a.id = NEW.cliente_endereco_id AND a.empresa_id = NEW.empresa_id
  ON CONFLICT (cliente_endereco_id, telefone)
    DO UPDATE SET vezes_usado = public.clientes_contatos.vezes_usado + 1, ultimo_uso_em = now();
  UPDATE public.clientes_enderecos SET whatsapp_cliente = NEW.destinatario_telefone
   WHERE id = NEW.cliente_endereco_id AND empresa_id = NEW.empresa_id
     AND whatsapp_cliente IS DISTINCT FROM NEW.destinatario_telefone;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ec_private.lembrar_contato_da_entrega() FROM PUBLIC, anon, authenticated;
