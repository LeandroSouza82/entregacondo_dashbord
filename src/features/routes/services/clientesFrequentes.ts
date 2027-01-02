import { requireCompanyId } from '../../../lib/company';
import { supabase } from '../../../lib/supabase';
import type { ClienteEnderecoItem } from '../types/clienteEndereco';

/** Os clientes mais atendidos, para escolher com um toque. Cartório não é cliente. */
export async function listarClientesFrequentes(quantos = 6): Promise<ClienteEnderecoItem[]> {
  const { data, error } = await supabase.from('clientes_enderecos').select('*')
    .eq('empresa_id', await requireCompanyId()).or('tipo_local.is.null,tipo_local.neq.cartorio')
    .order('total_entregas_realizadas', { ascending: false }).order('nome_identificador').limit(quantos);
  if (error) throw error;
  return (data || []) as ClienteEnderecoItem[];
}
