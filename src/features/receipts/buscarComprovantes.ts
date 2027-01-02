import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import type { Database } from '../../types/database';
import type { ClienteDaEntrega } from '../deliveries/carregarEntregas';
import { periodRange } from '../deliveries/deliveryList';
import { semAcento } from '../routes/services/observacoes';
import type { DadosDoComprovante } from './dadosDoComprovante';

/** Cada consulta com busca traz no máximo isto, do mais recente para o mais antigo. */
export const LIMITE_BUSCA = 1000;
export type FiltroResultado = 'todos' | 'concluidos' | 'nao_realizados';

export type Comprovante = Database['public']['Tables']['entrega_comprovantes']['Row'] & {
  entregas: {
    destinatario_nome: string; destinatario_telefone: string | null; unidade_apartamento: string | null;
    codigo_rastreio: string; tipo_tarefa: string; motorista_id: string | null; cliente_endereco_id: string;
    clientes_enderecos: ClienteDaEntrega | null; motoristas: { nome: string } | null;
  };
};

const COLUNAS = '*,entregas!inner(destinatario_nome,destinatario_telefone,unidade_apartamento,codigo_rastreio,tipo_tarefa,motorista_id,cliente_endereco_id,'
  + 'motoristas(nome),clientes_enderecos!inner(nome_identificador,endereco_completo,latitude,longitude,whatsapp_cliente,tempo_medio_minutos,tipo_local))';

const palavras = (busca: string) => semAcento(busca).split(/\s+/).filter(Boolean);

/** O banco diferencia acentos: letras que podem ter acento viram "qualquer letra" e a conferência exata é feita depois. */
export function padraoDeBusca(busca: string): string {
  const maior = palavras(busca).sort((a, b) => b.length - a.length)[0] || '';
  return `%${maior.replace(/[^a-z0-9]|[aeiouc]|n/g, '_')}%`;
}

export function combinaComBusca(c: Comprovante, busca: string): boolean {
  const e = c.entregas;
  const texto = semAcento([e.destinatario_nome, e.unidade_apartamento, e.codigo_rastreio, c.recebedor_nome,
    e.clientes_enderecos?.nome_identificador, e.clientes_enderecos?.endereco_completo].filter(Boolean).join(' '));
  return palavras(busca).every(p => texto.includes(p));
}

export interface Pagina { itens: Comprovante[]; temMais: boolean; buscaAmpla: boolean }

export async function buscarComprovantes({ busca, dia, filtro, limite }: { busca: string; dia: string; filtro: FiltroResultado; limite: number }): Promise<Pagina> {
  const empresa = await requireCompanyId();
  const consulta = (quantos: number) => {
    let q = supabase.from('entrega_comprovantes').select(COLUNAS).eq('empresa_id', empresa);
    if (dia) { const { start, end } = periodRange('dia', dia); q = q.gte('concluida_em', start).lt('concluida_em', end); }
    if (filtro === 'concluidos') q = q.neq('recebedor_tipo', 'tentativa_falha');
    if (filtro === 'nao_realizados') q = q.eq('recebedor_tipo', 'tentativa_falha');
    return q.order('concluida_em', { ascending: false }).order('entrega_id').limit(quantos);
  };
  if (!busca.trim()) {
    const { data, error } = await consulta(limite + 1);
    if (error) throw error;
    const itens = data as unknown as Comprovante[];
    return { itens: itens.slice(0, limite), temMais: itens.length > limite, buscaAmpla: false };
  }
  // Quem recebeu, dados do pedido e cadastro do cliente ficam em tabelas diferentes: uma consulta para cada.
  const p = padraoDeBusca(busca);
  const respostas = await Promise.all([
    consulta(LIMITE_BUSCA).ilike('recebedor_nome', p),
    consulta(LIMITE_BUSCA).or(['destinatario_nome', 'codigo_rastreio', 'unidade_apartamento'].map(c => `${c}.ilike.${p}`).join(','), { referencedTable: 'entregas' }),
    consulta(LIMITE_BUSCA).or(['nome_identificador', 'endereco_completo'].map(c => `${c}.ilike.${p}`).join(','), { referencedTable: 'entregas.clientes_enderecos' }),
  ]);
  const achados = new Map<string, Comprovante>();
  for (const { data, error } of respostas) {
    if (error) throw error;
    for (const c of data as unknown as Comprovante[]) if (combinaComBusca(c, busca)) achados.set(c.entrega_id, c);
  }
  const itens = [...achados.values()].sort((a, b) => Date.parse(b.concluida_em) - Date.parse(a.concluida_em));
  return { itens: itens.slice(0, limite), temMais: itens.length > limite, buscaAmpla: respostas.some(r => r.data?.length === LIMITE_BUSCA) };
}

/** Um comprovante inteiro, com as imagens liberadas por dez minutos. Imagem que não abrir é avisada, sem esconder o resto. */
export async function abrirComprovante(entregaId: string, empresaNome: string): Promise<{ comprovante: Comprovante; dados: DadosDoComprovante; imagensComFalha: boolean }> {
  const empresa = await requireCompanyId();
  const { data, error } = await supabase.from('entrega_comprovantes').select(COLUNAS).eq('empresa_id', empresa).eq('entrega_id', entregaId).single();
  if (error || !data) throw error || new Error('Comprovante não encontrado.');
  const comprovante = data as unknown as Comprovante, e = comprovante.entregas;
  const assinar = async (caminho: string | null) => caminho
    ? (await supabase.storage.from('entregas-comprovantes').createSignedUrl(caminho, 600)).data?.signedUrl ?? null : null;
  const [foto_url, assinatura_url, historico] = await Promise.all([
    assinar(comprovante.foto_path), assinar(comprovante.assinatura_path),
    comprovante.recebedor_tipo === 'tentativa_falha'
      ? supabase.from('historico_atendimentos').select('motivo_falha').eq('entrega_id', entregaId).eq('sucesso', false).order('data_hora_conclusao', { ascending: false }).limit(1) : null,
  ]);
  if (historico?.error) throw historico.error;
  const unidade = e.unidade_apartamento && e.unidade_apartamento !== e.destinatario_nome ? ` · ${e.unidade_apartamento}` : '';
  return {
    comprovante,
    imagensComFalha: Boolean((comprovante.foto_path && !foto_url) || (comprovante.assinatura_path && !assinatura_url)),
    dados: {
      ...comprovante, foto_url, assinatura_url, empresa_nome: empresaNome,
      destinatario_nome: e.destinatario_nome + unidade, endereco: e.clientes_enderecos?.endereco_completo,
      tipo_tarefa: e.tipo_tarefa, codigo_rastreio: e.codigo_rastreio, motorista_nome: e.motoristas?.nome,
      motivo_falha: historico?.data?.[0]?.motivo_falha,
    },
  };
}
