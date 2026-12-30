import type { SolicitacaoAcessoItem } from '../types/accessApproval';
export const veiculoPendente = (item: SolicitacaoAcessoItem) => item.veiculo_declarado?.status_analise === 'pendente';
/** Vínculo aprovado, mas o motorista ainda não cadastrou o veículo: não consegue operar. */
export const aprovadoSemVeiculo = (item: SolicitacaoAcessoItem) => item.status === 'aprovado' && !item.veiculo_declarado;
const placa = (p?: string | null) => (p ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
/** Já tinha outro veículo na frota. "SEM-PLACA" é quem foi aprovado antes de cadastrar a moto. */
export const trocandoVeiculo = (item: SolicitacaoAcessoItem) =>
  !!item.motorista_veiculo && item.motorista_placa !== 'SEM-PLACA' && placa(item.motorista_placa) !== placa(item.veiculo_declarado?.placa);
/** Começou o cadastro no app e ainda não mandou a CNH: o pedido só conta quando chegar completo. */
export const faltaCnh = (item: SolicitacaoAcessoItem) => item.status === 'pendente' && !!item.identificacao && !item.identificacao.cnh;
/** Pedido de entrada ou veículo novo. Quem foi recusado sai da fila, com o veículo junto. */
export const aguardandoAnalise = (item: SolicitacaoAcessoItem) => (item.status === 'pendente' && !faltaCnh(item)) || (!['pendente', 'rejeitado'].includes(item.status) && veiculoPendente(item));
