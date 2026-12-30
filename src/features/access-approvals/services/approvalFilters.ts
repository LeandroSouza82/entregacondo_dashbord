import type { SolicitacaoAcessoItem } from '../types/accessApproval';
export const veiculoPendente = (item: SolicitacaoAcessoItem) => item.veiculo_declarado?.status_analise === 'pendente';
/** Vínculo aprovado, mas o motorista ainda não cadastrou o veículo: não consegue operar. */
export const aprovadoSemVeiculo = (item: SolicitacaoAcessoItem) => item.status === 'aprovado' && !item.veiculo_declarado;
/** Pedido de entrada ou veículo novo. Quem foi recusado sai da fila, com o veículo junto. */
export const aguardandoAnalise = (item: SolicitacaoAcessoItem) => item.status === 'pendente' || (item.status !== 'rejeitado' && veiculoPendente(item));
