/** Funções de quem recebeu/entregou — mesma lista do app do motorista e do banco. */
const labels: Record<string, string> = {
  sindico: "Síndico(a)",
  subsindico: "Subsíndico(a)",
  zelador: "Zelador(a)",
  porteiro: "Porteiro(a)",
  faxineiro: "Faxineiro(a)",
  recepcao: "Recepcionista",
  seguranca: "Segurança",
  administrador_predial: "Administrador(a) predial",
  proprio_cliente: "O próprio cliente",
  morador: "Morador(a)",
  familiar: "Familiar",
  vizinho: "Vizinho(a)",
  inquilino: "Inquilino(a)",
  diarista: "Diarista / Doméstica",
  caseiro: "Caseiro(a)",
  funcionario: "Funcionário(a)",
  gerente: "Gerente",
  proprietario: "Proprietário(a)",
  correios: "Correios",
  locker: "Locker (armário de encomendas)",
  responsavel_coleta: "Responsável pela coleta",
  outro: "Outra pessoa",
  tentativa_falha: "Ocorrência",
};
export const receiptLabel = (value: string) =>
  labels[value] || value.replaceAll("_", " ");
