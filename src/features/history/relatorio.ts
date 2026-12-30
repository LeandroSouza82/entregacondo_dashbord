/** Contas dos Relatórios, sem React nem Supabase. */
import { csvCell } from '../deliveries/deliveryList';
import { ESQUECIDO_APOS_MIN, attendanceTypeLabel, localHistoryDate, summarizeAttendance, type AttendanceRecord } from './attendanceHistory';

export interface Barra { chave: string; eixo: string; titulo: string; total: number; concluidos: number; falhas: number }

const doDia = (dia: string) => new Date(`${dia}T12:00:00`);
const curto = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const somar = (d: Date, dias: number) => { const n = new Date(d); n.setDate(n.getDate() + dias); return n; };

/** Uma barra por dia até 31 dias, por semana até 4 meses e por mês depois disso, para caber no celular. */
export function barrasDoPeriodo(registros: AttendanceRecord[], inicio: string, fim: string): Barra[] {
  const primeiro = doDia(inicio), ultimo = doDia(fim);
  const dias = Math.round((ultimo.getTime() - primeiro.getTime()) / 86_400_000) + 1;
  const barras: (Barra & { ate: string })[] = [];
  for (let d = primeiro; d <= ultimo;) {
    let proximo: Date, titulo: string, eixo: string;
    if (dias <= 31) {
      proximo = somar(d, 1);
      titulo = `Dia ${curto(d)}`;
      const semana = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      eixo = dias <= 10 ? `${semana} ${d.getDate()}` : barras.length % 5 === 0 ? String(d.getDate()) : '';
    } else if (dias <= 124) {
      proximo = somar(d, 7);
      const fimDaSemana = somar(proximo, -1);
      titulo = `De ${curto(d)} a ${curto(fimDaSemana > ultimo ? ultimo : fimDaSemana)}`;
      eixo = barras.length % 3 === 0 ? curto(d) : '';
    } else {
      proximo = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12);
      titulo = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      titulo = titulo.charAt(0).toLocaleUpperCase('pt-BR') + titulo.slice(1);
      eixo = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    }
    barras.push({ chave: localHistoryDate(d), ate: localHistoryDate(proximo), eixo, titulo, total: 0, concluidos: 0, falhas: 0 });
    d = proximo;
  }
  for (const r of registros) {
    const dia = localHistoryDate(new Date(r.completedAt));
    const barra = barras.find(b => dia >= b.chave && dia < b.ate);
    if (!barra) continue;
    barra.total++;
    if (r.success) barra.concluidos++; else barra.falhas++;
  }
  return barras;
}

export function porMotorista(registros: AttendanceRecord[]) {
  const grupos = new Map<string, AttendanceRecord[]>();
  for (const r of registros) grupos.set(r.driverId, [...(grupos.get(r.driverId) ?? []), r]);
  return [...grupos].map(([id, linhas]) => ({ id, nome: linhas[0].driver, ...summarizeAttendance(linhas) }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Motivos mais comuns primeiro. Os raros se juntam em "Outros motivos". */
export function motivosDasFalhas(registros: AttendanceRecord[], maximo = 6) {
  const grupos = new Map<string, { nome: string; total: number }>();
  for (const r of registros) {
    if (r.success) continue;
    const nome = r.reason.replace(/[.\s]+$/, '') || 'Motivo não informado', chave = nome.toLocaleLowerCase('pt-BR');
    const grupo = grupos.get(chave) ?? { nome, total: 0 };
    grupo.total++;
    grupos.set(chave, grupo);
  }
  const lista = [...grupos.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
  if (lista.length <= maximo) return lista;
  const resto = lista.slice(maximo - 1);
  return [...lista.slice(0, maximo - 1), { nome: 'Outros motivos', total: resto.reduce((s, m) => s + m.total, 0) }];
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function buscarAtendimentos(registros: AttendanceRecord[], busca: string, resultado: '' | 'ok' | 'falha') {
  const termo = semAcento(busca.trim());
  return registros.filter(r => (!resultado || r.success === (resultado === 'ok')) && semAcento(`${r.client} ${r.address} ${r.code}`).includes(termo));
}

export const minutos = (m: number | null) => m === null ? 'Sem dados' : m > 0 && m < 1 ? 'menos de 1 min' : `${Math.round(m)} min`;
export const duracao = (r: AttendanceRecord) => r.minutes > ESQUECIDO_APOS_MIN ? 'ficou aberto mais de 3 h' : minutos(r.minutes);

export function atendimentosCsv(registros: AttendanceRecord[]): string {
  const linhas = registros.map(r => [
    new Date(r.completedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), r.code, r.client, r.address,
    attendanceTypeLabel(r.type), r.description, r.driver, r.success ? 'Concluído' : 'Não realizado',
    r.minutes.toLocaleString('pt-BR', { maximumFractionDigits: 1 }), r.success ? '' : r.reason || 'Motivo não informado',
  ].map(csvCell).join(';'));
  return '\uFEFF' + ['Data e hora;Código;Cliente;Endereço;Tipo;Descrição;Motorista;Resultado;Minutos;Motivo', ...linhas].join('\r\n');
}
