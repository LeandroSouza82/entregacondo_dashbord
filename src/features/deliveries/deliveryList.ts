/**
 * Regras puras da lista de entregas e da Visão geral (sem React nem Supabase),
 * para poderem ser testadas isoladamente.
 */

export type StatusGroup = 'todas' | 'pendentes' | 'em_transito' | 'entregues' | 'ocorrencias' | 'canceladas';
export type PeriodKey = 'hoje' | '7d' | '30d' | 'todas';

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

export function statusGroup(status: string): Exclude<StatusGroup, 'todas'> {
  if (status === 'entregue') return 'entregues';
  if (status === 'tentativa_falha' || status === 'falha' || status === 'falhou') return 'ocorrencias';
  if (status === 'em_transito' || status === 'atribuida') return 'em_transito';
  if (status === 'cancelada') return 'canceladas';
  return 'pendentes';
}

export function countByGroup(rows: Pick<DeliveryLike, 'status'>[]): Record<StatusGroup, number> {
  const counts: Record<StatusGroup, number> = { todas: rows.length, pendentes: 0, em_transito: 0, entregues: 0, ocorrencias: 0, canceladas: 0 };
  for (const row of rows) counts[statusGroup(row.status)]++;
  return counts;
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
}

export function filterDeliveries<T extends DeliveryLike>(
  rows: T[],
  { group = 'todas', driverId = '', kind = '', search = '' }: { group?: StatusGroup; driverId?: string; kind?: string; search?: string },
  driverNames: Record<string, string> = {},
): T[] {
  const term = normalize(search.trim());
  return rows.filter(row => {
    if (group !== 'todas' && statusGroup(row.status) !== group) return false;
    if (driverId === 'sem_motorista' ? row.motorista_id : driverId && row.motorista_id !== driverId) return false;
    if (kind && row.tipo_tarefa !== kind) return false;
    if (!term) return true;
    const haystack = [
      row.codigo_rastreio, row.destinatario_nome, row.unidade_apartamento,
      row.clientes_enderecos?.nome_identificador, row.clientes_enderecos?.endereco_completo,
      row.motorista_id ? driverNames[row.motorista_id] : '',
    ].filter(Boolean).join(' ');
    return normalize(haystack).includes(term);
  });
}

/** Início do período em ISO, contando dias no fuso do navegador. `todas` não filtra. */
export function periodStart(period: PeriodKey, now = new Date()): string | null {
  if (period === 'todas') return null;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === '7d') start.setDate(start.getDate() - 6);
  if (period === '30d') start.setDate(start.getDate() - 29);
  return start.toISOString();
}

export function paginate<T>(rows: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * size;
  return { items: rows.slice(from, from + size), page: current, pages, from: rows.length ? from + 1 : 0, to: Math.min(from + size, rows.length) };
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

export interface DayBar { key: string; label: string; total: number; delivered: number; isToday: boolean }

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Entregas por dia nos últimos 7 dias (hoje por último), no fuso do navegador. */
export function lastSevenDays(rows: Pick<DeliveryLike, 'created_at' | 'status'>[], now = new Date()): DayBar[] {
  const days: DayBar[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(now);
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() - offset);
    const label = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(day).replace('.', '');
    days.push({ key: dayKey(day), label: label.charAt(0).toLocaleUpperCase('pt-BR') + label.slice(1), total: 0, delivered: 0, isToday: offset === 0 });
  }
  const byKey = new Map(days.map(day => [day.key, day]));
  for (const row of rows) {
    if (!Number.isFinite(Date.parse(row.created_at)) || row.status === 'cancelada') continue;
    const day = byKey.get(dayKey(new Date(row.created_at)));
    if (!day) continue;
    day.total++;
    if (row.status === 'entregue') day.delivered++;
  }
  return days;
}

const STATUS_TEXT: Record<Exclude<StatusGroup, 'todas'>, string> = {
  pendentes: 'Pendente', em_transito: 'Em trânsito', entregues: 'Entregue', ocorrencias: 'Ocorrência', canceladas: 'Cancelada',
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
    STATUS_TEXT[statusGroup(row.status)],
    receivers[row.id] || '',
  ].map(csvCell).join(';'));
  // BOM para o Excel abrir acentos corretamente; ";" é o separador padrão do Excel em pt-BR.
  return '﻿' + [header.join(';'), ...lines].join('\r\n');
}
