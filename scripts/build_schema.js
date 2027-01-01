import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const MODULES_DIR = path.join(rootDir, 'supabase', 'modules-sql');
const FUNCTIONS_DIR = path.join(rootDir, 'supabase', 'functions-sql');
const OUTPUT_FILE = path.join(rootDir, 'supabase', 'schema.sql');

const FILE_ORDER = [
  // 1. Tabelas estruturais e Helpers de Autorização
  path.join(MODULES_DIR, '01_tables_core.sql'),
  path.join(MODULES_DIR, '01b_helpers.sql'),
  path.join(MODULES_DIR, '02_tables_vehicles.sql'),
  path.join(MODULES_DIR, '03_tables_logistics.sql'),
  path.join(MODULES_DIR, '03b_route_rules.sql'),

  path.join(MODULES_DIR, '04_storage.sql'),
  path.join(MODULES_DIR, '04a_storage_constraints.sql'),

  // 2. Funções de negócio (RPCs)
  path.join(FUNCTIONS_DIR, 'fn_validar_completude_veiculo.sql'),
  path.join(FUNCTIONS_DIR, 'fn_usuario_pode_operar_motorista.sql'),
  path.join(FUNCTIONS_DIR, 'reservar_upload_evidencia.sql'),
  path.join(FUNCTIONS_DIR, 'descartar_evidencia_temporaria.sql'),
  path.join(FUNCTIONS_DIR, 'reivindicar_itens_limpeza_storage.sql'),
  path.join(FUNCTIONS_DIR, 'retomar_limpeza_falha.sql'),
  path.join(FUNCTIONS_DIR, 'registrar_limpeza_storage_executada.sql'),
  path.join(FUNCTIONS_DIR, 'solicitar_acesso_empresa.sql'),
  path.join(FUNCTIONS_DIR, 'aprovar_solicitacao_motorista.sql'),
  path.join(FUNCTIONS_DIR, 'rejeitar_solicitacao_acesso.sql'),
  path.join(FUNCTIONS_DIR, 'suspender_acesso_membro.sql'),
  path.join(FUNCTIONS_DIR, 'reativar_acesso_membro.sql'),
  path.join(FUNCTIONS_DIR, 'alterar_papel_membro.sql'),
  path.join(FUNCTIONS_DIR, 'cadastrar_meu_veiculo.sql'),
  path.join(FUNCTIONS_DIR, 'anexar_documento_veiculo.sql'),
  path.join(FUNCTIONS_DIR, 'remover_documento_veiculo.sql'),
  path.join(FUNCTIONS_DIR, 'analisar_veiculo_motorista.sql'),
  path.join(FUNCTIONS_DIR, 'despachar_rota_transacional.sql'),
  path.join(FUNCTIONS_DIR, 'iniciar_rota.sql'),
  path.join(MODULES_DIR, '07_driver_order_inbox.sql'),
  path.join(FUNCTIONS_DIR, 'reordenar_paradas_rota.sql'),
  path.join(FUNCTIONS_DIR, 'concluir_rota.sql'),
  path.join(FUNCTIONS_DIR, 'registrar_conclusao_entrega.sql'),
  path.join(FUNCTIONS_DIR, 'concluir_atendimento_entrega.sql'),
  path.join(FUNCTIONS_DIR, 'atualizar_localizacao_motorista.sql'),
  path.join(FUNCTIONS_DIR, 'enviar_servicos_motorista.sql'),
  path.join(MODULES_DIR, '08_push_notifications.sql'),
  path.join(FUNCTIONS_DIR, 'obter_meu_status_acesso.sql'),
  path.join(FUNCTIONS_DIR, 'sincronizar_meu_perfil.sql'),
  path.join(FUNCTIONS_DIR, 'salvar_cliente_endereco.sql'),
  path.join(FUNCTIONS_DIR, 'bootstrap_primeiro_gestor.sql'),

  // 3. Segurança e Grants
  path.join(MODULES_DIR, '05_rls_policies.sql'),
  path.join(MODULES_DIR, '06_grants.sql'),
  path.join(FUNCTIONS_DIR, 'consultar_convite_motorista.sql'),
  path.join(MODULES_DIR, '09_customer_tracking.sql'),
  path.join(FUNCTIONS_DIR, 'obter_comprovante_publico.sql'),
  path.join(MODULES_DIR, '10_receipt_sharing.sql'),
  path.join(MODULES_DIR, '11_company_trial.sql'),
  path.join(MODULES_DIR, '12_subscription_payments.sql'),
  path.join(MODULES_DIR, '13_trial_registration.sql'),
  path.join(MODULES_DIR, '13_early_subscription.sql'),
  path.join(MODULES_DIR, '14_interesse_motoristas.sql'),
  path.join(MODULES_DIR, '15_helper_caller_guard.sql'),
  path.join(MODULES_DIR, '16_performance_indexes_rls.sql'),
  path.join(MODULES_DIR, '17_invite_rate_limit.sql'),
  path.join(MODULES_DIR, '18_free_road_quota.sql'),
  path.join(MODULES_DIR, '19_company_start_point.sql'),
  path.join(MODULES_DIR, '20_tracking_vehicle_type.sql'),
  path.join(MODULES_DIR, '21_clientes_contatos.sql'),
  path.join(MODULES_DIR, '22_ocorrencias_resolvidas.sql'),
  path.join(MODULES_DIR, '23_limpar_observacao_cliente.sql'),
  path.join(MODULES_DIR, '24_mensagem_problema.sql'),
  path.join(MODULES_DIR, '25_avisos_motoristas.sql'),
  path.join(MODULES_DIR, '26_identificacao_motorista.sql'),
  path.join(MODULES_DIR, '27_recusa_por_item.sql'),
  path.join(MODULES_DIR, '28_conferencia_retirada.sql'),
  path.join(MODULES_DIR, '29_inicio_sem_internet.sql'),
  path.join(MODULES_DIR, '30_avisos_e_aceite.sql'),
  path.join(MODULES_DIR, '31_passar_pedidos.sql'),
  path.join(MODULES_DIR, '32_assinatura_inteligente.sql'),
  path.join(MODULES_DIR, '33_pix_assinatura.sql'),
  path.join(MODULES_DIR, '34_gerenciar_assinatura.sql'),
  path.join(MODULES_DIR, '35_relatos.sql'),
  path.join(MODULES_DIR, '36_protecao_teste_gratis.sql'),
];

function buildSchema() {
  console.log('Compilando schema.sql a partir dos módulos SQL...');

  let output = `-- ==============================================================================
-- ENTREGA CONDO - MODELAGEM DE DADOS DO BANCO SUPABASE (GERADO DETERMINISTICAMENTE)
-- Gerado por: scripts/build_schema.js
-- Fonte: supabase/modules-sql/ e supabase/functions-sql/
-- Não edite este arquivo manualmente. Edite os módulos individuais correspondentes.
-- ==============================================================================

`;

  for (const filePath of FILE_ORDER) {
    if (!fs.existsSync(filePath)) {
      console.error(`Erro: Arquivo não encontrado: ${filePath}`);
      process.exit(1);
    }

    const relName = path.relative(rootDir, filePath).replace(/\\/g, '/');
    const content = fs.readFileSync(filePath, 'utf8').trim();

    output += `\n-- ------------------------------------------------------------------------------\n`;
    output += `-- MÓDULO: ${relName}\n`;
    output += `-- ------------------------------------------------------------------------------\n\n`;
    output += content + '\n';
  }

  // Realtime publication block
  output += `
-- ------------------------------------------------------------------------------
-- PUBLICAÇÃO REALTIME
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.empresa_membros;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.solicitacoes_acesso;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.veiculos_motoristas;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.veiculos_documentos;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.rotas_planejadas;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.entregas;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.pedidos_fluxo;
    END IF;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;
`;

  // Sem dados de demonstração no esquema de produção.
  fs.writeFileSync(OUTPUT_FILE, output, 'utf8');
  console.log(`schema.sql gerado com sucesso em: ${OUTPUT_FILE} (${output.length} bytes)`);
}

buildSchema();
