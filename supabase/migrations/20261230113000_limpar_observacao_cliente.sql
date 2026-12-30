-- salvar_cliente_endereco guarda a observação antiga quando a nova vem vazia (de propósito:
-- a Nova rota salva clientes sem observação). Apagar é uma decisão explícita da gestão.
CREATE OR REPLACE FUNCTION public.limpar_observacao_cliente(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_empresa uuid;
BEGIN
  SELECT empresa_id INTO v_empresa FROM public.clientes_enderecos WHERE id = p_id;
  IF v_empresa IS NULL OR auth.uid() IS NULL OR public.fn_usuario_e_gestor_empresa(v_empresa, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para este cliente.' USING ERRCODE = '42501';
  END IF;
  -- destinatario_padrao guarda o complemento dos cadastros antigos, mostrado junto da observação.
  UPDATE public.clientes_enderecos SET observacoes_acesso = NULL, destinatario_padrao = NULL, updated_at = now() WHERE id = p_id;
  RETURN jsonb_build_object('sucesso', true);
END $$;
REVOKE ALL ON FUNCTION public.limpar_observacao_cliente(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.limpar_observacao_cliente(uuid) TO authenticated;
