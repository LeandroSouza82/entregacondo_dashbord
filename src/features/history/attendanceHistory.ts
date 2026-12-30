import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';

export interface AttendanceRecord {
  id: string;
  deliveryId: string;
  code: string;
  client: string;
  address: string;
  driverId: string;
  driver: string;
  type: string;
  description: string;
  completedAt: string;
  success: boolean;
  reason: string;
  minutes: number;
}

interface HistoryRow {
  id: string; entrega_id: string; motorista_id: string; data_hora_conclusao: string;
  sucesso: boolean; motivo_falha: string | null; tempo_total_minutos: number | string;
  entregas: { empresa_id: string; codigo_rastreio: string; destinatario_nome: string; tipo_tarefa: string; descricao_outro: string | null };
  motoristas: { nome: string } | null;
  clientes_enderecos: { nome_identificador: string; endereco_completo: string } | null;
}

export function historyDateRange(startDate: string, endDate: string) {
  const parse = (date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Informe as duas datas do período.');
    const value = new Date(`${date}T00:00:00`);
    if (!Number.isFinite(value.getTime()) || localHistoryDate(value) !== date) throw new Error('Informe datas válidas.');
    return value;
  };
  const start = parse(startDate), end = parse(endDate);
  if (start > end) throw new Error('A data inicial deve ser anterior ou igual à data final.');
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function localHistoryDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

export async function loadAttendanceHistory(startDate: string, endDate: string, signal: AbortSignal): Promise<AttendanceRecord[]> {
  const period = historyDateRange(startDate, endDate);
  const company = await requireCompanyId();
  const records: AttendanceRecord[] = [];
  for (let offset = 0; ; offset += 500) {
    if (signal.aborted) throw new DOMException('Consulta cancelada.', 'AbortError');
    const result = await supabase.from('historico_atendimentos')
      .select('id,entrega_id,motorista_id,data_hora_conclusao,sucesso,motivo_falha,tempo_total_minutos,entregas!inner(empresa_id,codigo_rastreio,destinatario_nome,tipo_tarefa,descricao_outro),motoristas(nome),clientes_enderecos(nome_identificador,endereco_completo)')
      .eq('entregas.empresa_id', company).gte('data_hora_conclusao', period.start).lt('data_hora_conclusao', period.end)
      .order('data_hora_conclusao', { ascending: false }).order('id').range(offset, offset + 499).abortSignal(signal);
    if (result.error) throw new Error('Não foi possível consultar o histórico. Tente novamente.');
    const rows = (result.data || []) as unknown as HistoryRow[];
    for (const row of rows) {
      if (row.entregas?.empresa_id !== company) throw new Error('Não foi possível confirmar a empresa dos registros.');
      const minutes = Number(row.tempo_total_minutos);
      if (typeof row.sucesso !== 'boolean' || !Number.isFinite(minutes) || minutes < 0 || !Number.isFinite(Date.parse(row.data_hora_conclusao))) {
        throw new Error('Um atendimento contém dados incompletos. Atualize a consulta.');
      }
      records.push({ id: row.id, deliveryId: row.entrega_id, code: row.entregas.codigo_rastreio,
        client: row.entregas.destinatario_nome || row.clientes_enderecos?.nome_identificador || 'Local não informado',
        address: row.clientes_enderecos?.endereco_completo || '', driverId: row.motorista_id,
        driver: row.motoristas?.nome || 'Motorista não informado', type: row.entregas.tipo_tarefa,
        description: row.entregas.descricao_outro || '', completedAt: row.data_hora_conclusao,
        success: row.sucesso, reason: row.motivo_falha?.trim() || '', minutes });
    }
    if (rows.length < 500) break;
  }
  return records;
}

export const ESQUECIDO_APOS_MIN = 180;

export function summarizeAttendance(records: AttendanceRecord[]) {
  const completed = records.filter((row) => row.success);
  // Atendimento esquecido aberto no app conta como feito, mas não diz quanto a parada demora.
  const timed = completed.filter((row) => row.minutes <= ESQUECIDO_APOS_MIN);
  return { total: records.length, completed: completed.length, failed: records.length - completed.length, forgotten: completed.length - timed.length,
    average: timed.length ? timed.reduce((sum, row) => sum + row.minutes, 0) / timed.length : null };
}

export function attendanceTypeLabel(type: string) {
  return type === 'entrega' ? 'Entrega' : type === 'coleta' ? 'Coleta' : 'Outros';
}
