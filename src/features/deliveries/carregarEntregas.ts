import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import { filtroDoPeriodo, periodRange, statusComAceite, statusComResolucao, statusGroup, type DeliveryLike, type PeriodKey } from './deliveryList';

export const LIMITE_ENTREGAS = 2000;

export interface ClienteDaEntrega {
  nome_identificador: string;
  tipo_local?: string | null;
  endereco_completo: string;
  latitude: number;
  longitude: number;
  whatsapp_cliente: string | null;
  tempo_medio_minutos: number | null;
}
export interface EntregaDaLista extends DeliveryLike {
  cliente_endereco_id: string;
  rota_id: string | null;
  chegada_em: string | null;
  ordem_na_rota: number | null;
  coleta_origem_id: string | null;
  com_pacote: boolean; // o pacote já está na mão do motorista
  destinatario_telefone: string | null;
  descricao_outro: string | null;
  prioridade: 'baixa' | 'normal' | 'alta' | 'urgente';
  observacoes_gestor: string | null;
  clientes_enderecos: ClienteDaEntrega | null;
}
export interface ComprovanteDaLista {
  recebedor_tipo: string;
  recebedor_nome: string | null;
  observacao: string | null;
  foto_path: string | null;
  assinatura_path: string | null;
  concluida_em: string;
  duracao_segundos: number;
}
export interface MotoristaDaLista { id: string; nome: string; ativo: boolean }
export interface DadosEntregas {
  entregas: EntregaDaLista[];
  passouDoLimite: boolean;
  motoristas: MotoristaDaLista[];
  comprovantes: Record<string, ComprovanteDaLista>;
  motivos: Record<string, string>;
}

/** Banco que ainda não recebeu a atualização: a tela funciona, só não há problemas resolvidos. */
const tabelaAusente = (codigo?: string) => codigo === '42P01' || codigo === 'PGRST205';

export async function carregarEntregas(periodo: PeriodKey, dia = '', empresaId?: string): Promise<DadosEntregas> {
  const empresa = empresaId ?? await requireCompanyId();
  const [entregas, motoristas] = await Promise.all([
    supabase.from('entregas')
      .select('id,codigo_rastreio,cliente_endereco_id,rota_id,chegada_em,ordem_na_rota,coleta_origem_id,destinatario_nome,destinatario_telefone,unidade_apartamento,status,tipo_tarefa,descricao_outro,prioridade,observacoes_gestor,motorista_id,janela_inicio,janela_fim,data_hora_entrega,created_at,clientes_enderecos(nome_identificador,endereco_completo,latitude,longitude,whatsapp_cliente,tempo_medio_minutos,tipo_local)')
      .eq('empresa_id', empresa).or(filtroDoPeriodo(periodRange(periodo, dia)))
      .order('created_at', { ascending: false }).limit(LIMITE_ENTREGAS + 1),
    supabase.from('motoristas').select('id,nome,ativo').eq('empresa_id', empresa).order('nome'),
  ]);
  if (entregas.error) throw entregas.error;
  if (motoristas.error) throw motoristas.error;
  const todas = (entregas.data || []) as unknown as EntregaDaLista[];
  const visiveis = todas.slice(0, LIMITE_ENTREGAS);

  const comprovantes: Record<string, ComprovanteDaLista> = {}, motivos: Record<string, string> = {}, resolucoes: Record<string, string> = {}, etapas: Record<string, string> = {};
  for (let i = 0; i < visiveis.length; i += 200) {
    const lote = visiveis.slice(i, i + 200);
    const falhas = lote.filter(e => e.status === 'tentativa_falha').map(e => e.id);
    const encerradas = lote.filter(e => e.status === 'tentativa_falha' || e.status === 'cancelada').map(e => e.id);
    const abertas = lote.filter(e => statusGroup(e.status) === 'a_caminho').map(e => e.id);
    const [recibos, historico, resolvidas, fluxo] = await Promise.all([
      supabase.from('entrega_comprovantes')
        .select('entrega_id,recebedor_tipo,recebedor_nome,observacao,foto_path,assinatura_path,concluida_em,duracao_segundos')
        .eq('empresa_id', empresa).in('entrega_id', lote.map(e => e.id)),
      falhas.length ? supabase.from('historico_atendimentos').select('entrega_id,motivo_falha').in('entrega_id', falhas) : null,
      encerradas.length ? supabase.from('ocorrencias_resolvidas').select('entrega_id,resolucao').eq('empresa_id', empresa).in('entrega_id', encerradas) : null,
      abertas.length ? supabase.from('pedidos_fluxo').select('entrega_id,etapa').eq('empresa_id', empresa).in('entrega_id', abertas) : null,
    ]);
    if (recibos.error) throw recibos.error;
    if (historico?.error) throw historico.error;
    if (resolvidas?.error && !tabelaAusente(resolvidas.error.code)) throw resolvidas.error;
    if (fluxo?.error && !tabelaAusente(fluxo.error.code)) throw fluxo.error;
    for (const { entrega_id, ...recibo } of recibos.data || []) comprovantes[entrega_id] = recibo;
    for (const h of historico?.data || []) if (h.motivo_falha?.trim()) motivos[h.entrega_id] = h.motivo_falha.trim();
    for (const r of resolvidas?.data || []) resolucoes[r.entrega_id] = r.resolucao;
    for (const f of fluxo?.data || []) etapas[f.entrega_id] = f.etapa;
  }
  const coletadas = new Set(visiveis.filter(e => e.status === 'entregue').map(e => e.id));
  return {
    entregas: visiveis.map(e => ({
      ...e, com_pacote: e.tipo_tarefa === 'entrega' && etapas[e.id] === 'liberado' && (!e.coleta_origem_id || coletadas.has(e.coleta_origem_id)),
      status: statusComAceite(statusComResolucao(e.status, resolucoes[e.id]), etapas[e.id]),
    })),
    passouDoLimite: todas.length > LIMITE_ENTREGAS,
    motoristas: (motoristas.data || []) as MotoristaDaLista[],
    comprovantes, motivos,
  };
}

/** Quem pode refazer a entrega: o motorista dela primeiro, depois os outros ativos. */
export function motoristasPara(entrega: Pick<EntregaDaLista, 'motorista_id'>, motoristas: MotoristaDaLista[]): MotoristaDaLista[] {
  const ativos = motoristas.filter(m => m.ativo);
  return [...ativos.filter(m => m.id === entrega.motorista_id), ...ativos.filter(m => m.id !== entrega.motorista_id)];
}
