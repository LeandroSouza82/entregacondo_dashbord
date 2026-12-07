-- Desempenho em escala.
-- 1) Índices nas chaves estrangeiras (joins e exclusões em cascata sem varrer a tabela inteira).
-- 2) Políticas RLS com (select auth.uid()): o Postgres calcula o usuário uma vez por
--    consulta, não uma vez por linha. A regra de acesso é exatamente a mesma.

CREATE INDEX IF NOT EXISTS idx_auditoria_acessos_empresa_id ON public.auditoria_acessos (empresa_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_acessos_executado_por ON public.auditoria_acessos (executado_por);
CREATE INDEX IF NOT EXISTS idx_auditoria_acessos_motorista_id ON public.auditoria_acessos (motorista_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_acessos_user_id ON public.auditoria_acessos (user_id);
CREATE INDEX IF NOT EXISTS idx_cadastros_empresas_tipo_pessoa_documento ON ec_private.cadastros_empresas (tipo_pessoa, documento);
CREATE INDEX IF NOT EXISTS idx_clientes_enderecos_empresa_id ON public.clientes_enderecos (empresa_id);
CREATE INDEX IF NOT EXISTS idx_documentos_teste_empresa_id ON ec_private.documentos_teste (empresa_id);
CREATE INDEX IF NOT EXISTS idx_documentos_teste_titular_id ON ec_private.documentos_teste (titular_id);
CREATE INDEX IF NOT EXISTS idx_empresa_membros_aprovado_por ON public.empresa_membros (aprovado_por);
CREATE INDEX IF NOT EXISTS idx_empresa_membros_user_id ON public.empresa_membros (user_id);
CREATE INDEX IF NOT EXISTS idx_entrega_comprovantes_registrado_por ON public.entrega_comprovantes (registrado_por);
CREATE INDEX IF NOT EXISTS idx_entregas_cliente_endereco_id ON public.entregas (cliente_endereco_id);
CREATE INDEX IF NOT EXISTS idx_entregas_motorista_id ON public.entregas (motorista_id);
CREATE INDEX IF NOT EXISTS idx_entregas_rota_id ON public.entregas (rota_id);
CREATE INDEX IF NOT EXISTS idx_historico_atendimentos_cliente_endereco_id ON public.historico_atendimentos (cliente_endereco_id);
CREATE INDEX IF NOT EXISTS idx_historico_atendimentos_entrega_id ON public.historico_atendimentos (entrega_id);
CREATE INDEX IF NOT EXISTS idx_historico_atendimentos_motorista_id ON public.historico_atendimentos (motorista_id);
CREATE INDEX IF NOT EXISTS idx_motoristas_empresa_id ON public.motoristas (empresa_id);
CREATE INDEX IF NOT EXISTS idx_motoristas_user_id ON public.motoristas (user_id);
CREATE INDEX IF NOT EXISTS idx_pagamentos_assinatura_checkout_id ON ec_private.pagamentos_assinatura (checkout_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_fluxo_empresa_id ON public.pedidos_fluxo (empresa_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_fluxo_lote_id ON public.pedidos_fluxo (lote_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_fluxo_motorista_id ON public.pedidos_fluxo (motorista_id);
CREATE INDEX IF NOT EXISTS idx_push_dispositivos_empresa_id ON public.push_dispositivos (empresa_id);
CREATE INDEX IF NOT EXISTS idx_push_dispositivos_user_id ON public.push_dispositivos (user_id);
CREATE INDEX IF NOT EXISTS idx_push_envios_dispositivo_id ON public.push_envios (dispositivo_id);
CREATE INDEX IF NOT EXISTS idx_push_envios_empresa_id ON public.push_envios (empresa_id);
CREATE INDEX IF NOT EXISTS idx_push_envios_rota_id ON public.push_envios (rota_id);
CREATE INDEX IF NOT EXISTS idx_push_envios_user_id ON public.push_envios (user_id);
CREATE INDEX IF NOT EXISTS idx_rotas_planejadas_motorista_id ON public.rotas_planejadas (motorista_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_acesso_decidido_por ON public.solicitacoes_acesso (decidido_por);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_acesso_motorista_vinculado_id ON public.solicitacoes_acesso (motorista_vinculado_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_acesso_user_id ON public.solicitacoes_acesso (user_id);
CREATE INDEX IF NOT EXISTS idx_storage_limpeza_fila_claimed_by ON public.storage_limpeza_fila (claimed_by);
CREATE INDEX IF NOT EXISTS idx_storage_limpeza_fila_user_id ON public.storage_limpeza_fila (user_id);
CREATE INDEX IF NOT EXISTS idx_veiculos_documentos_analisado_por ON public.veiculos_documentos (analisado_por);
CREATE INDEX IF NOT EXISTS idx_veiculos_documentos_empresa_id ON public.veiculos_documentos (empresa_id);
CREATE INDEX IF NOT EXISTS idx_veiculos_documentos_user_id ON public.veiculos_documentos (user_id);
CREATE INDEX IF NOT EXISTS idx_veiculos_motoristas_analisado_por ON public.veiculos_motoristas (analisado_por);
CREATE INDEX IF NOT EXISTS idx_veiculos_motoristas_empresa_id ON public.veiculos_motoristas (empresa_id);

DROP POLICY IF EXISTS "Gestores leem auditoria da empresa" ON public.auditoria_acessos;
CREATE POLICY "Gestores leem auditoria da empresa" ON public.auditoria_acessos AS PERMISSIVE FOR SELECT TO authenticated
  USING (fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())));

DROP POLICY IF EXISTS "Leitura de clientes enderecos por gestao ou motorista atribuido" ON public.clientes_enderecos;
CREATE POLICY "Leitura de clientes enderecos por gestao ou motorista atribuido" ON public.clientes_enderecos AS PERMISSIVE FOR SELECT TO authenticated
  USING ((fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())) OR (EXISTS ( SELECT 1
   FROM entregas ent
  WHERE ((ent.cliente_endereco_id = clientes_enderecos.id) AND (ent.motorista_id = fn_motorista_id_do_usuario((select auth.uid()))) AND (ent.status = ANY (ARRAY['atribuida'::text, 'em_transito'::text])))))));

-- device_push_tokens existe em produção, mas foi criada fora deste repositório.
DO $$
BEGIN
  IF to_regclass('public.device_push_tokens') IS NOT NULL THEN
    DROP POLICY IF EXISTS device_push_tokens_owner ON public.device_push_tokens;
    CREATE POLICY device_push_tokens_owner ON public.device_push_tokens AS PERMISSIVE FOR ALL TO authenticated
      USING ((user_id = (select auth.uid())))
      WITH CHECK ((user_id = (select auth.uid())));
  END IF;
END $$;

DROP POLICY IF EXISTS "Leitura de membros por membros da empresa" ON public.empresa_membros;
CREATE POLICY "Leitura de membros por membros da empresa" ON public.empresa_membros AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (select auth.uid())) OR fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid()))));

DROP POLICY IF EXISTS "Gestao configura cidade da propria empresa" ON public.empresas;
CREATE POLICY "Gestao configura cidade da propria empresa" ON public.empresas AS PERMISSIVE FOR UPDATE TO authenticated
  USING (fn_usuario_e_gestor_empresa(id, (select auth.uid())))
  WITH CHECK (fn_usuario_e_gestor_empresa(id, (select auth.uid())));

DROP POLICY IF EXISTS "Leitura de entregas por gestao ou motorista atribuido" ON public.entregas;
CREATE POLICY "Leitura de entregas por gestao ou motorista atribuido" ON public.entregas AS PERMISSIVE FOR SELECT TO authenticated
  USING ((fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())) OR ((motorista_id = fn_motorista_id_do_usuario((select auth.uid()))) AND (EXISTS ( SELECT 1
   FROM (empresa_membros em
     JOIN empresas e ON ((e.id = em.empresa_id)))
  WHERE ((em.empresa_id = entregas.empresa_id) AND (em.user_id = (select auth.uid())) AND (em.status = 'aprovado'::text) AND (e.ativa = true)))))));

DROP POLICY IF EXISTS "Leitura de historico por gestao ou motorista" ON public.historico_atendimentos;
CREATE POLICY "Leitura de historico por gestao ou motorista" ON public.historico_atendimentos AS PERMISSIVE FOR SELECT TO authenticated
  USING (((motorista_id = fn_motorista_id_do_usuario((select auth.uid()))) OR (EXISTS ( SELECT 1
   FROM entregas e
  WHERE ((e.id = historico_atendimentos.entrega_id) AND fn_usuario_e_gestor_empresa(e.empresa_id, (select auth.uid())))))));

DROP POLICY IF EXISTS "Leitura de motoristas autorizada" ON public.motoristas;
CREATE POLICY "Leitura de motoristas autorizada" ON public.motoristas AS PERMISSIVE FOR SELECT TO authenticated
  USING ((fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())) OR ((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM (empresa_membros em
     JOIN empresas e ON ((e.id = em.empresa_id)))
  WHERE ((em.empresa_id = motoristas.empresa_id) AND (em.user_id = (select auth.uid())) AND (em.status = 'aprovado'::text) AND (em.motorista_id = motoristas.id) AND (e.ativa = true)))))));

DROP POLICY IF EXISTS "Localizacao restrita a gestao ou proprio condutor" ON public.motoristas;
CREATE POLICY "Localizacao restrita a gestao ou proprio condutor" ON public.motoristas AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())) OR ((user_id = (select auth.uid())) AND fn_usuario_pode_operar_motorista(empresa_id, id))));

DROP POLICY IF EXISTS pedidos_fluxo_leitura ON public.pedidos_fluxo;
CREATE POLICY pedidos_fluxo_leitura ON public.pedidos_fluxo AS PERMISSIVE FOR SELECT TO authenticated
  USING ((fn_usuario_pode_operar_motorista(empresa_id, motorista_id) OR fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid()))));

DROP POLICY IF EXISTS "Usuarios atualizam apenas proprio perfil" ON public.perfis_usuarios;
CREATE POLICY "Usuarios atualizam apenas proprio perfil" ON public.perfis_usuarios AS PERMISSIVE FOR UPDATE TO authenticated
  USING ((id = (select auth.uid())))
  WITH CHECK ((id = (select auth.uid())));

DROP POLICY IF EXISTS "Usuarios visualizam proprio perfil ou de membros da mesma empre" ON public.perfis_usuarios;
CREATE POLICY "Usuarios visualizam proprio perfil ou de membros da mesma empre" ON public.perfis_usuarios AS PERMISSIVE FOR SELECT TO authenticated
  USING (((id = (select auth.uid())) OR (EXISTS ( SELECT 1
   FROM (empresa_membros m1
     JOIN empresa_membros m2 ON ((m1.empresa_id = m2.empresa_id)))
  WHERE ((m1.user_id = (select auth.uid())) AND (m2.user_id = perfis_usuarios.id) AND (m1.status = 'aprovado'::text))))));

DROP POLICY IF EXISTS "Leitura de rotas por gestao ou motorista atribuido" ON public.rotas_planejadas;
CREATE POLICY "Leitura de rotas por gestao ou motorista atribuido" ON public.rotas_planejadas AS PERMISSIVE FOR SELECT TO authenticated
  USING ((fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())) OR ((motorista_id = fn_motorista_id_do_usuario((select auth.uid()))) AND (EXISTS ( SELECT 1
   FROM (empresa_membros em
     JOIN empresas e ON ((e.id = em.empresa_id)))
  WHERE ((em.empresa_id = rotas_planejadas.empresa_id) AND (em.user_id = (select auth.uid())) AND (em.status = 'aprovado'::text) AND (e.ativa = true)))))));

DROP POLICY IF EXISTS "Leitura de solicitacoes pelo usuario ou gestao" ON public.solicitacoes_acesso;
CREATE POLICY "Leitura de solicitacoes pelo usuario ou gestao" ON public.solicitacoes_acesso AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (select auth.uid())) OR fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid()))));

DROP POLICY IF EXISTS "Gestores e condutores visualizam fila de limpeza da empresa" ON public.storage_limpeza_fila;
CREATE POLICY "Gestores e condutores visualizam fila de limpeza da empresa" ON public.storage_limpeza_fila AS PERMISSIVE FOR SELECT TO authenticated
  USING ((fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid())) OR (user_id = (select auth.uid()))));

DROP POLICY IF EXISTS "Leitura de documentos por condutor ou gestao" ON public.veiculos_documentos;
CREATE POLICY "Leitura de documentos por condutor ou gestao" ON public.veiculos_documentos AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (select auth.uid())) OR fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid()))));

DROP POLICY IF EXISTS "Leitura de veiculos por condutor ou gestao" ON public.veiculos_motoristas;
CREATE POLICY "Leitura de veiculos por condutor ou gestao" ON public.veiculos_motoristas AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (select auth.uid())) OR fn_usuario_e_gestor_empresa(empresa_id, (select auth.uid()))));
