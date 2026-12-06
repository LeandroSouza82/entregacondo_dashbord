import type { FiltroStatusAcesso, SolicitacaoAcessoItem } from '../types/accessApproval';
export const veiculoPendente = (item: SolicitacaoAcessoItem) => item.veiculo_declarado?.status_analise === 'pendente';
export const aguardandoAnalise = (item: SolicitacaoAcessoItem) => item.status === 'pendente' || veiculoPendente(item);
export function correspondeAoFiltro(item: SolicitacaoAcessoItem, filtro: FiltroStatusAcesso) {
  if (filtro === 'todos') return true;
  if (filtro === 'pendente') return aguardandoAnalise(item);
  if (filtro === 'veiculo_pendente') return veiculoPendente(item);
  if (filtro === 'suspenso') return item.status === 'suspenso' || item.status === 'rejeitado';
  return item.status === filtro;
}
