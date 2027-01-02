import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import { requireCompanyId, hasActiveSupabaseSession } from '../../../lib/company';
import type { ClienteEnderecoItem } from '../types/clienteEndereco';

export const TAMANHO_PAGINA_ENDERECOS = 30;

/** Lista somente cadastros da empresa autenticada; não consulta mapas. */
export async function listarEnderecosSalvos({
  empresaId, termo = '', campo = 'nome', inicio = 0, semCartorios = false,
}: {
  empresaId?: string;
  termo?: string;
  campo?: 'nome' | 'endereco';
  inicio?: number;
  semCartorios?: boolean;
}): Promise<{ itens: ClienteEnderecoItem[]; temMais: boolean }> {
  if (!isSupabaseConfigured || !(await hasActiveSupabaseSession())) {
    throw new Error('Entre na sua conta para consultar os cadastros salvos.');
  }
  const empresaAutenticada = await requireCompanyId();
  if (!empresaAutenticada || (empresaId && empresaId !== empresaAutenticada)) {
    throw new Error('Não foi possível confirmar a empresa deste cadastro.');
  }
  const offset = Math.max(0, Math.floor(inicio));
  const coluna = campo === 'nome' ? 'nome_identificador' : 'endereco_completo';
  let query = supabase.from('clientes_enderecos').select('*').eq('empresa_id', empresaAutenticada);
  if (semCartorios) query = query.or('tipo_local.is.null,tipo_local.neq.cartorio');
  const texto = termo.trim().replace(/[\\%_]/g, '\\$&');
  if (texto) query = query.ilike(coluna, `%${texto}%`);
  const { data, error } = await query.order(coluna, { ascending: true }).order('id', { ascending: true })
    .range(offset, offset + TAMANHO_PAGINA_ENDERECOS);
  if (error) throw new Error('Não foi possível carregar os cadastros. Tente novamente.');
  const itens = (data || []) as ClienteEnderecoItem[];
  return { itens: itens.slice(0, TAMANHO_PAGINA_ENDERECOS), temMais: itens.length > TAMANHO_PAGINA_ENDERECOS };
}
