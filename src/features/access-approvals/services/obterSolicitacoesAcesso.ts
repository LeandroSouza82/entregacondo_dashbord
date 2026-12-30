import { requireCompanyId, hasActiveSupabaseSession } from '../../../lib/company';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import type { SolicitacaoAcessoItem, MotoristaFrotaItem, StatusAcesso } from '../types/accessApproval';
import type { VeiculoDeclarado } from '../../vehicles/types/vehicle';
import { carregarIdentificacoes } from './identificacao';
import type { DocumentoVeiculoItem } from '../../vehicle-documents/types/vehicleDocument';

export interface ResultadoConsultaSolicitacoes {
  solicitacoes: SolicitacaoAcessoItem[];
  motoristas: MotoristaFrotaItem[];
}

export async function obterSolicitacoesAcesso(): Promise<ResultadoConsultaSolicitacoes> {
  if (!isSupabaseConfigured) throw new Error('Supabase não configurado. Verifique as variáveis de ambiente.');
  if (!(await hasActiveSupabaseSession())) throw new Error('Entre novamente na sua conta para consultar os cadastros.');
  const companyId = await requireCompanyId();
  const [company, requests, members, vehicles, documents, drivers, identificacoes] = await Promise.all([
    supabase.from('empresas').select('nome').eq('id', companyId).single(),
    supabase.from('solicitacoes_acesso').select('id, empresa_id, user_id, papel_solicitado, status, motorista_vinculado_id, motivo_decisao, decidido_em, created_at').eq('empresa_id', companyId).order('created_at', { ascending: false }),
    supabase.from('empresa_membros').select('id, user_id, empresa_id, papel, status, motorista_id, motivo_decisao, created_at').eq('empresa_id', companyId).eq('papel', 'motorista'),
    supabase.from('veiculos_motoristas').select('*').eq('empresa_id', companyId),
    supabase.from('veiculos_documentos').select('*').eq('empresa_id', companyId),
    supabase.from('motoristas').select('*').eq('empresa_id', companyId),
    carregarIdentificacoes(companyId),
  ]);
  for (const [label, result] of [['empresa', company], ['solicitações', requests], ['vínculos', members], ['veículos', vehicles], ['documentos', documents], ['motoristas', drivers]] as const) {
    if (result.error) throw new Error(`Falha ao consultar ${label}: ${result.error.message}. Atualize antes de analisar.`);
  }
  const userIds = [...new Set([...(requests.data ?? []), ...(members.data ?? [])].map(item => item.user_id))];
  const profiles = userIds.length ? await supabase.from('perfis_usuarios').select('id,nome,email,telefone,avatar_url').in('id', userIds) : { data: [], error: null };
  if (profiles.error) throw new Error(`Falha ao consultar perfis: ${profiles.error.message}`);
  const fleet = (drivers.data ?? []) as MotoristaFrotaItem[];
  const declared = (vehicles.data ?? []) as VeiculoDeclarado[];
  const evidence = (documents.data ?? []) as DocumentoVeiculoItem[];
  // A linked driver may have no historic access request. Vehicle review never
  // creates a replacement request or changes the approved driver membership.
  const rows = [
    ...(requests.data ?? []).map(request => ({ ...request, solicitacao_id: request.id })),
    ...(members.data ?? []).filter(member => !requests.data?.some(request => request.user_id === member.user_id)).map(member => ({
      id: `membro:${member.id}`, solicitacao_id: null, user_id: member.user_id,
      empresa_id: member.empresa_id, status: member.status, motorista_vinculado_id: member.motorista_id,
      motivo_decisao: member.motivo_decisao, decidido_em: null, created_at: member.created_at,
    })),
  ];
  return { motoristas: fleet, solicitacoes: rows.map(row => {
    const member = members.data?.find(value => value.user_id === row.user_id);
    const profile = profiles.data?.find(value => value.id === row.user_id);
    const driverId = member?.motorista_id ?? row.motorista_vinculado_id;
    const driver = fleet.find(value => value.id === driverId && value.empresa_id === companyId);
    const vehicle = declared.find(value => value.user_id === row.user_id && value.empresa_id === companyId);
    return {
      id: row.id, solicitacao_id: row.solicitacao_id, membro_id: member?.id,
      empresa_id: companyId, empresa_nome: company.data?.nome ?? 'Empresa', user_id: row.user_id,
      usuario_nome: identificacoes.get(row.user_id)?.nome || profile?.nome || `Condutor (${row.user_id.slice(0, 8)})`,
      usuario_email: profile?.email || 'E-mail não disponível', usuario_telefone: profile?.telefone,
      usuario_avatar: profile?.avatar_url, papel_solicitado: 'motorista', status: (member?.status ?? row.status) as StatusAcesso,
      motorista_vinculado_id: driverId, motorista_nome: driver?.nome,
      motorista_veiculo: driver?.veiculo_modelo, motorista_placa: driver?.veiculo_placa,
      veiculo_declarado: vehicle ?? null,
      documentos: vehicle ? evidence.filter(document => document.veiculo_id === vehicle.id && document.empresa_id === companyId) : [],
      identificacao: identificacoes.get(row.user_id) ?? null,
      motivo_decisao: member?.motivo_decisao ?? row.motivo_decisao, decidido_em: row.decidido_em, created_at: row.created_at,
    };
  }) };
}
