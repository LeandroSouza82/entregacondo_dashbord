import { supabase } from '../../lib/supabase';

export type ConferenciaCnpj = { situacao: 'ativa' | 'inativa' | 'nao_encontrada' | 'indisponivel'; razaoSocial: string };

/** Mensagem para o CNPJ que não pode seguir; vazio quando pode. Consulta fora do ar não impede o cadastro. */
export const RECUSA_CNPJ: Record<ConferenciaCnpj['situacao'], string> = {
  ativa: '', indisponivel: '',
  inativa: 'Este CNPJ não está ativo na Receita Federal. Confira o número ou contate o suporte.',
  nao_encontrada: 'Não localizamos este CNPJ. Se a empresa foi aberta recentemente, cadastre-se com o CPF do responsável ou contate o suporte.',
};

export async function conferirCnpj(cnpj: string): Promise<ConferenciaCnpj> {
  try {
    const { data, error } = await supabase.functions.invoke('conferir-cnpj', { body: { cnpj } });
    if (!error && data?.situacao in RECUSA_CNPJ) return { situacao: data.situacao, razaoSocial: data.razao_social || '' };
  } catch { /* segue como indisponível */ }
  return { situacao: 'indisponivel', razaoSocial: '' };
}
