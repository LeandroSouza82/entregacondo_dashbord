/** Por que esta conta não entra no painel, em palavras simples, e o que a pessoa pode fazer. */
export type AccessAction = 'tentar' | 'trocar';
export type AccessProblem = { titulo: string; mensagem: string; acao: AccessAction };
export type AccessStatus = {
  empresa_id?: string; empresa_nome?: string; status?: string; papel?: string; motivo?: string; mensagem?: string;
};

export class AccessProblemError extends Error {
  readonly problema: AccessProblem;
  constructor(problema: AccessProblem) { super(problema.mensagem); this.problema = problema; }
}

export const SEM_CONEXAO: AccessProblem = {
  titulo: 'Não conseguimos conferir seu acesso', acao: 'tentar',
  mensagem: 'Pode ser a conexão com a internet ou uma falha temporária. Sua conta não foi alterada. Tente novamente em instantes.',
};
export const SESSAO_ENCERRADA: AccessProblem = {
  titulo: 'Sua sessão expirou', mensagem: 'Por segurança, entre novamente com a sua conta.', acao: 'trocar',
};

/** O servidor respondeu, mas a conta não é de um gestor aprovado. */
export function problemaDeAcesso(acesso: AccessStatus | null): AccessProblem {
  const empresa = acesso?.empresa_nome ? ` da empresa ${acesso.empresa_nome}` : '';
  if (acesso?.status === 'nao_autenticado') return SESSAO_ENCERRADA;
  if (acesso?.papel === 'motorista') return {
    titulo: 'Esta conta é de motorista', acao: 'trocar',
    mensagem: `Ela está cadastrada como motorista${empresa} e só funciona no aplicativo do celular. Para abrir o painel, entre com a conta de gestor.`,
  };
  const motivo = acesso?.motivo ? ` Motivo: ${acesso.motivo}` : '';
  if (acesso?.status === 'suspenso') return { titulo: 'Acesso suspenso', acao: 'trocar', mensagem: `${acesso.mensagem || 'O acesso desta conta está suspenso.'}${motivo}` };
  if (acesso?.status === 'rejeitado') return { titulo: 'Acesso recusado', acao: 'trocar', mensagem: `${acesso.mensagem || 'O pedido de acesso desta conta foi recusado.'}${motivo}` };
  if (acesso?.status === 'pendente') return { titulo: 'Aguardando aprovação', acao: 'tentar', mensagem: `O pedido desta conta ainda precisa ser aprovado pela gestão${empresa}.` };
  return { titulo: 'Esta conta não abre o painel', mensagem: 'Ela não tem acesso de gestão. Entre com a conta de gestor da sua empresa.', acao: 'trocar' };
}
