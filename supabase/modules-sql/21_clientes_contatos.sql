-- Agenda de contatos por cliente/condomínio (zelador, síndico, portaria...).
-- Todo número usado numa entrega fica salvo automaticamente e volta como sugestão.
CREATE TABLE IF NOT EXISTS public.clientes_contatos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  cliente_endereco_id uuid NOT NULL REFERENCES public.clientes_enderecos(id) ON DELETE CASCADE,
  telefone varchar(15) NOT NULL CHECK (telefone ~ '^[1-9][0-9]{9,14}$'),
  funcao varchar(40),
  nome varchar(80),
  vezes_usado integer NOT NULL DEFAULT 0 CHECK (vezes_usado >= 0),
  ultimo_uso_em timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cliente_endereco_id, telefone)
);
CREATE INDEX IF NOT EXISTS clientes_contatos_empresa_idx ON public.clientes_contatos(empresa_id);
ALTER TABLE public.clientes_contatos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.clientes_contatos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.clientes_contatos TO authenticated;
DROP POLICY IF EXISTS "Gestao le contatos dos clientes" ON public.clientes_contatos;
CREATE POLICY "Gestao le contatos dos clientes" ON public.clientes_contatos FOR SELECT TO authenticated
  USING (public.fn_usuario_e_gestor_empresa(empresa_id, (SELECT auth.uid())));

-- Bancos criados com a lista antiga de tipos passam a aceitar o cartório.
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.clientes_enderecos'::regclass AND conname='clientes_enderecos_tipo_local_check') THEN
    ALTER TABLE public.clientes_enderecos DROP CONSTRAINT clientes_enderecos_tipo_local_check,
      ADD CONSTRAINT clientes_enderecos_tipo_local_check CHECK (tipo_local IN ('condominio_horizontal', 'edificio_vertical', 'comercial', 'casa_rua', 'cartorio'));
  END IF;
END $$;

-- Grava/atualiza o contato quando uma entrega é criada com telefone.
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
DROP TRIGGER IF EXISTS trg_lembrar_contato_da_entrega ON public.entregas;
CREATE TRIGGER trg_lembrar_contato_da_entrega AFTER INSERT ON public.entregas
  FOR EACH ROW EXECUTE FUNCTION ec_private.lembrar_contato_da_entrega();

-- Gestor dá nome/função ao contato (ex.: "Zelador", "João"), cria um novo ou remove.
CREATE OR REPLACE FUNCTION public.salvar_contato_cliente(p_cliente_endereco_id uuid, p_telefone text, p_funcao text DEFAULT NULL, p_nome text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_empresa uuid; v_tel text := regexp_replace(coalesce(p_telefone,''),'\D','','g'); v_id uuid;
BEGIN
  IF length(v_tel) IN (10,11) THEN v_tel := '55' || v_tel; END IF; -- DDD + número => Brasil
  SELECT empresa_id INTO v_empresa FROM public.clientes_enderecos WHERE id = p_cliente_endereco_id;
  IF v_empresa IS NULL OR NOT public.fn_usuario_e_gestor_empresa(v_empresa, (SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Sem permissão para este cliente.' USING ERRCODE = '42501'; END IF;
  IF v_tel !~ '^[1-9][0-9]{9,14}$' THEN RETURN jsonb_build_object('sucesso',false,'mensagem','Telefone inválido.'); END IF;
  INSERT INTO public.clientes_contatos(empresa_id, cliente_endereco_id, telefone, funcao, nome)
  VALUES (v_empresa, p_cliente_endereco_id, v_tel, NULLIF(left(btrim(p_funcao),40),''), NULLIF(left(btrim(p_nome),80),''))
  ON CONFLICT (cliente_endereco_id, telefone) DO UPDATE
    SET funcao = COALESCE(EXCLUDED.funcao, public.clientes_contatos.funcao),
        nome = COALESCE(EXCLUDED.nome, public.clientes_contatos.nome)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('sucesso',true,'id',v_id);
END $$;
CREATE OR REPLACE FUNCTION public.remover_contato_cliente(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_empresa uuid;
BEGIN
  SELECT empresa_id INTO v_empresa FROM public.clientes_contatos WHERE id = p_id;
  IF v_empresa IS NULL OR NOT public.fn_usuario_e_gestor_empresa(v_empresa, (SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Sem permissão para este contato.' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.clientes_contatos WHERE id = p_id;
  RETURN jsonb_build_object('sucesso',true);
END $$;
REVOKE ALL ON FUNCTION public.salvar_contato_cliente(uuid,text,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remover_contato_cliente(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_contato_cliente(uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remover_contato_cliente(uuid) TO authenticated;

-- Recupera os números já usados em entregas e os salvos no cadastro.
INSERT INTO public.clientes_contatos(empresa_id, cliente_endereco_id, telefone, vezes_usado, ultimo_uso_em)
SELECT a.empresa_id, a.id, e.destinatario_telefone, count(*), max(e.created_at)
  FROM public.entregas e JOIN public.clientes_enderecos a ON a.id = e.cliente_endereco_id AND a.empresa_id = e.empresa_id
 WHERE e.destinatario_telefone ~ '^[1-9][0-9]{9,14}$'
 GROUP BY a.empresa_id, a.id, e.destinatario_telefone
ON CONFLICT (cliente_endereco_id, telefone) DO NOTHING;
INSERT INTO public.clientes_contatos(empresa_id, cliente_endereco_id, telefone, vezes_usado, ultimo_uso_em)
SELECT empresa_id, id, whatsapp_cliente, 0, coalesce(updated_at, created_at)
  FROM public.clientes_enderecos WHERE whatsapp_cliente ~ '^[1-9][0-9]{9,14}$'
ON CONFLICT (cliente_endereco_id, telefone) DO NOTHING;
UPDATE public.clientes_enderecos a SET whatsapp_cliente = c.telefone
  FROM (SELECT DISTINCT ON (cliente_endereco_id) cliente_endereco_id, telefone FROM public.clientes_contatos
         ORDER BY cliente_endereco_id, ultimo_uso_em DESC) c
 WHERE a.id = c.cliente_endereco_id AND a.whatsapp_cliente IS NULL;
