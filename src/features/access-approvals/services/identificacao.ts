import { supabase } from '../../../lib/supabase';
import type { Database } from '../../../types/database';
import type { DocumentoParaVer } from '../../vehicle-documents/types/vehicleDocument';

type Linha = Database['public']['Tables']['motoristas_identificacao']['Row'];
export interface Identificacao { nome: string; cpf: string; cnh: DocumentoParaVer | null }

/** O banco ainda sem a tabela responde com um destes códigos: o painel segue como antes. */
const TABELA_AUSENTE = ['42P01', 'PGRST205'];

/** Nome, CPF e CNH enviados pelo app, por usuário. Quem entrou antes desse passo não aparece. */
export async function carregarIdentificacoes(empresa: string): Promise<Map<string, Identificacao>> {
  const { data, error } = await supabase.from('motoristas_identificacao')
    .select('user_id,nome,cpf,cnh_storage_path,cnh_mime_type,cnh_tamanho_bytes').eq('empresa_id', empresa);
  if (error) {
    if (TABELA_AUSENTE.includes(error.code)) return new Map();
    throw new Error(`Falha ao consultar CPF e CNH: ${error.message}. Atualize antes de analisar.`);
  }
  return new Map((data as Linha[]).map(l => [l.user_id, { nome: l.nome, cpf: l.cpf, cnh: cnhParaVer(l) }]));
}

const cnhParaVer = (l: Linha): DocumentoParaVer | null => l.cnh_storage_path ? {
  tipo_documento: 'cnh', nome_arquivo: `CNH de ${l.nome}`, storage_path: l.cnh_storage_path,
  mime_type: l.cnh_mime_type ?? 'image/jpeg', tamanho_bytes: l.cnh_tamanho_bytes ?? 0,
} : null;

export const formatarCpf = (cpf: string) => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
