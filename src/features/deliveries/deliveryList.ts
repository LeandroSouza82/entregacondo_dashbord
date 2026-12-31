/**
 * Regras puras da lista de entregas e da Visão geral (sem React nem Supabase),
 * para poderem ser testadas isoladamente.
 */

export type StatusGroup = 'todas' | 'a_caminho' | 'entregues' | 'com_problema' | 'canceladas' | 'reenviadas';
export type PeriodKey = 'hoje' | 'ontem' | '7d' | 'dia';

export interface DeliveryLike {
  id: string;
  codigo_rastreio: string;
  destinatario_nome: string;
  unidade_apartamento: string | null;
  status: string;
  tipo_tarefa: string;
  motorista_id: string | null;
  janela_inicio: string | null;
  janela_fim: string | null;
  data_hora_entrega: string | null;
  created_at: string;
  clientes_enderecos?: { nome_identificador?: string | null; endereco_completo?: string | null } | null;
}

/** Situação só da tela: saiu deste motorista e virou um pedido novo com outro. No banco fica como cancelada. */
export const PASSADA_ADIANTE = 'passada_adiante';

export function statusGroup(status: string): Exclude<StatusGroup, 'todas'> {
  if (status === 'entregue') return 'entregues';
  if (status === 'tentativa_falha' || status === 'falha' || status === 'falhou') return 'com_problema';
  if (status === 'cancelada') return 'canceladas';
  if (status === 'nova_tentativa' || status === PASSADA_ADIANTE) return 'reenviadas';
  return 'a_caminho';
}

/** A decisão da gestão vale por cima da situação original, que continua no banco como histórico. */
export function statusComResolucao(status: string, resolucao?: string): string {
  if (status === 'cancelada' && resolucao === 'nova_tentativa') return PASSADA_ADIANTE;
  return status === 'tentativa_falha' && resolucao ? resolucao : status;
}

/** Situação só da tela: o pedido foi enviado, mas o motorista ainda não aceitou. No banco ele segue como atribuído. */
export const AGUARDANDO_ACEITE = 'aguardando_aceite';

export function statusComAceite(status: string, etapa?: string): string {
  return etapa === 'ofertado' && statusGroup(status) === 'a_caminho' ? AGUARDANDO_ACEITE : status;
}

export function countByGroup(rows: Pick<DeliveryLike, 'status'>[]): Record<StatusGroup, number> {
  const counts: Record<StatusGroup, number> = { todas: rows.length, a_caminho: 0, entregues: 0, com_problema: 0, canceladas: 0, reenviadas: 0 };
  for (const row of rows) counts[statusGroup(row.status)]++;
  return counts;
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
}

export function filterDeliveries<T extends DeliveryLike>(
  rows: T[],
  { group = 'todas', search = '' }: { group?: StatusGroup; search?: string },
  driverNames: Record<string, string> = {},
): T[] {
  const term = normalize(search.trim());
  return rows.filter(row => {
    if (group !== 'todas' && statusGroup(row.status) !== group) return false;
    if (!term) return true;
    const haystack = [
      row.codigo_rastreio, row.destinatario_nome, row.unidade_apartamento,
      row.clientes_enderecos?.nome_identificador, row.clientes_enderecos?.endereco_completo,
      row.motorista_id ? driverNames[row.motorista_id] : '',
    ].filter(Boolean).join(' ');
    return normalize(haystack).includes(term);
  });
}

/** Vale o dia em que a parada foi criada ou o dia em que foi feita: rota de ontem concluída hoje é trabalho de hoje. */
export function movimentadaDesde(entrega: Pick<DeliveryLike, 'created_at' | 'data_hora_entrega'>, inicio: string): boolean {
  const desde = Date.parse(inicio);
  return Date.parse(entrega.created_at) >= desde || Date.parse(entrega.data_hora_entrega ?? '') >= desde;
}

/** A mesma regra, escrita como filtro para o banco. */
export function filtroDoPeriodo({ start, end }: { start: string; end: string }): string {
  return ['created_at', 'data_hora_entrega'].map(c => `and(${c}.gte."${start}",${c}.lt."${end}")`).join(',');
}

/** Começo e fim do período em ISO, contando dias no fuso do navegador. `dia` é AAAA-MM-DD. */
export function periodRange(period: PeriodKey, dia = '', now = new Date()): { start: string; end: string } {
  const start = period === 'dia' && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? new Date(`${dia}T00:00:00`) : new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  if (period === 'ontem') { start.setDate(start.getDate() - 1); end.setDate(end.getDate() - 1); }
  if (period === '7d') start.setDate(start.getDate() - 6);
  return { start: start.toISOString(), end: end.toISOString() };
}

const time = (value: string) => value.slice(0, 5);

/** Janela combinada, ou horário de conclusão, para a coluna "Janela". */
export function windowLabel(row: Pick<DeliveryLike, 'janela_inicio' | 'janela_fim' | 'data_hora_entrega'>, timeZone?: string): string {
  if (row.janela_inicio && row.janela_fim) return `${time(row.janela_inicio)}–${time(row.janela_fim)}`;
  if (row.janela_inicio) return `a partir de ${time(row.janela_inicio)}`;
  if (row.janela_fim) return `até ${time(row.janela_fim)}`;
  if (row.data_hora_entrega && Number.isFinite(Date.parse(row.data_hora_entrega))) {
    return 'concluída às ' + new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(row.data_hora_entrega));
  }
  return '—';
}

export function greeting(hour: number) {
  return hour < 5 ? 'Boa noite' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
}

const STATUS_TEXT: Record<Exclude<StatusGroup, 'todas'>, string> = {
  a_caminho: 'A caminho', entregues: 'Entregue', com_problema: 'Com problema', canceladas: 'Cancelada', reenviadas: 'Enviada de novo',
};
const KIND_TEXT: Record<string, string> = { entrega: 'Entrega', coleta: 'Coleta', outros: 'Outros' };

/** Célula de CSV segura: aspas escapadas e fórmulas neutralizadas para planilhas. */
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function deliveriesCsv(
  rows: DeliveryLike[],
  driverNames: Record<string, string>,
  receivers: Record<string, string>,
  timeZone?: string,
): string {
  const header = ['Código', 'Tipo', 'Cliente', 'Unidade', 'Endereço', 'Motorista', 'Criada em', 'Janela', 'Status', 'Recebido por'];
  const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone });
  const lines = rows.map(row => [
    row.codigo_rastreio,
    KIND_TEXT[row.tipo_tarefa] || row.tipo_tarefa,
    row.destinatario_nome,
    row.unidade_apartamento || '',
    row.clientes_enderecos?.endereco_completo || '',
    row.motorista_id ? driverNames[row.motorista_id] || '' : '',
    Number.isFinite(Date.parse(row.created_at)) ? date.format(new Date(row.created_at)) : '',
    windowLabel(row, timeZone),
    row.status === AGUARDANDO_ACEITE ? 'Esperando o motorista aceitar' : row.status === PASSADA_ADIANTE ? 'Passada para outro motorista' : STATUS_TEXT[statusGroup(row.status)],
    receivers[row.id] || '',
  ].map(csvCell).join(';'));
  // BOM para o Excel abrir acentos corretamente; ";" é o separador padrão do Excel em pt-BR.
  return '﻿' + [header.join(';'), ...lines].join('\r\n');
}
