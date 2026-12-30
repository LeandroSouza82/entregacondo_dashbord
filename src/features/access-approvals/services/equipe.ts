import type { MotoristaFrotaItem, SolicitacaoAcessoItem } from '../types/accessApproval';
import { aprovadoSemVeiculo } from './approvalFilters';

export type TomEquipe = 'livre' | 'rota' | 'atencao' | 'parado';
export interface MembroDaEquipe {
  id: string; nome: string; veiculo: string; telefone: string; email: string;
  situacao: string; tom: TomEquipe; aviso: string; item?: SolicitacaoAcessoItem;
}

const STATUS: Record<string, [string, TomEquipe]> = {
  disponivel: ['Disponível', 'livre'], em_rota: ['Em rota', 'rota'], pausado: ['Em pausa', 'parado'], offline: ['Offline', 'parado'],
};

function situacao(motorista?: MotoristaFrotaItem, item?: SolicitacaoAcessoItem): [string, TomEquipe, string] {
  if (item?.status === 'suspenso') return ['Suspenso', 'atencao', `Não consegue entrar no app.${item.motivo_decisao ? ` Motivo: ${item.motivo_decisao}` : ''}`];
  if (motorista && !motorista.ativo) return ['Inativo', 'parado', ''];
  if (item && aprovadoSemVeiculo(item)) return ['Sem veículo', 'atencao', 'Só pode trabalhar depois de cadastrar o veículo pelo app.'];
  if (item?.veiculo_declarado?.status_analise === 'rejeitado') return ['Veículo recusado', 'atencao', `Precisa corrigir o veículo pelo app.${item.veiculo_declarado.motivo_rejeicao ? ` Motivo: ${item.veiculo_declarado.motivo_rejeicao}` : ''}`];
  return [...(STATUS[motorista?.status ?? ''] ?? ['Offline', 'parado']), ''] as [string, TomEquipe, string];
}

/** Junta a frota com o acesso de cada um. Quem tem acesso sem cadastro na frota também aparece. */
export function montarEquipe(motoristas: MotoristaFrotaItem[], itens: SolicitacaoAcessoItem[]): MembroDaEquipe[] {
  const ligados = itens.filter(i => i.status === 'aprovado' || i.status === 'suspenso');
  const usados = new Set<string>();
  const linha = (motorista?: MotoristaFrotaItem, item?: SolicitacaoAcessoItem): MembroDaEquipe => {
    const [texto, tom, aviso] = situacao(motorista, item);
    const modelo = motorista?.veiculo_modelo?.trim() || '';
    return {
      id: motorista?.id ?? item!.id, nome: motorista?.nome || item!.usuario_nome,
      veiculo: [modelo || 'Veículo não informado', motorista?.veiculo_placa].filter(Boolean).join(' · '),
      telefone: motorista?.telefone || item?.usuario_telefone || '', email: item?.usuario_email || motorista?.email || '',
      situacao: texto, tom, aviso, item,
    };
  };
  const frota = motoristas.map(m => {
    const item = ligados.find(i => i.motorista_vinculado_id === m.id || (m.user_id && i.user_id === m.user_id));
    if (item) usados.add(item.id);
    return linha(m, item);
  });
  return [...frota, ...ligados.filter(i => !usados.has(i.id)).map(i => linha(undefined, i))].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
