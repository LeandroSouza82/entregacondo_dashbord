import type { SolicitacaoAcessoItem } from '../types/accessApproval';
export const veiculoPendente = (item: SolicitacaoAcessoItem) => item.veiculo_declarado?.status_analise === 'pendente';
/** Vínculo aprovado, mas o motorista ainda não cadastrou o veículo: não consegue operar. */
export const aprovadoSemVeiculo = (item: SolicitacaoAcessoItem) => item.status === 'aprovado' && !item.veiculo_declarado;
/** Começou o cadastro no app e ainda não mandou a CNH: o pedido só conta quando chegar completo. */
export const faltaCnh = (item: SolicitacaoAcessoItem) => item.status === 'pendente' && !!item.identificacao && !item.identificacao.cnh;
/** Pedido de entrada ou veículo novo. Quem foi recusado sai da fila, com o veículo junto. */
export const aguardandoAnalise = (item: SolicitacaoAcessoItem) => (item.status === 'pendente' && !faltaCnh(item)) || (!['pendente', 'rejeitado'].includes(item.status) && veiculoPendente(item));
