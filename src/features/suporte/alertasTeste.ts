import { supabase } from '../../lib/supabase';
import { RELATOS_MUDARAM } from './relatos';

export const MOTIVOS = {
  motorista_cpf: { nome: 'Motorista repetido', texto: 'O mesmo CPF de motorista consta em outra empresa que já utilizou o teste grátis.' },
  placa: { nome: 'Veículo repetido', texto: 'A mesma placa consta em outra empresa que já utilizou o teste grátis.' },
  cnpj_raiz: { nome: 'Filial de empresa já cadastrada', texto: 'Este CNPJ pertence à mesma empresa de um teste grátis anterior.' },
  cnpj_nao_conferido: { nome: 'CNPJ não conferido', texto: 'A consulta pública não respondeu no momento do cadastro. Confira o CNPJ manualmente.' },
} as const;
export type AlertaTeste = {
  id: string; motivo: keyof typeof MOTIVOS; detalhe: string | null; verificado: boolean; criado_em: string;
  empresa: string; email: string | null; celular: string | null; teste_fim: string | null;
  anterior: string | null; anterior_email: string | null; anterior_teste_fim: string | null;
};

export async function contarAlertasTeste(): Promise<number> {
  const { data, error } = await supabase.rpc('alertas_teste_novos');
  return error || typeof data !== 'number' ? 0 : data;
}

export async function carregarAlertasTeste(verificados: boolean): Promise<AlertaTeste[]> {
  const { data, error } = await supabase.rpc('listar_alertas_teste', { p_verificados: verificados });
  if (error) throw new Error('Não foi possível carregar os alertas.');
  return data as unknown as AlertaTeste[];
}

export async function verificarAlertaTeste(id: string, verificado: boolean): Promise<void> {
  const { data, error } = await supabase.rpc('verificar_alerta_teste', { p_id: id, p_verificado: verificado });
  if (error || data !== true) throw new Error('Não foi possível salvar. Tente novamente.');
  window.dispatchEvent(new Event(RELATOS_MUDARAM));
}
