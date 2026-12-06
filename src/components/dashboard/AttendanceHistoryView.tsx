import { useEffect, useMemo, useState } from 'react';
import { RotateCw, Search } from 'lucide-react';
import { attendanceTypeLabel, historyDateRange, loadAttendanceHistory, localHistoryDate, summarizeAttendance, type AttendanceRecord } from '../../features/history/attendanceHistory';

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
const minutesLabel = (minutes: number | null) => minutes === null ? '—' : `${minutes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} min`;

export function AttendanceHistoryView() {
  const [start, setStart] = useState(() => localHistoryDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [end, setEnd] = useState(() => localHistoryDate());
  const [period, setPeriod] = useState(() => ({ start, end }));
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [periodError, setPeriodError] = useState('');
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [driver, setDriver] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void (async()=>{
      setLoading(true);setError('');setRecords([]);
      return loadAttendanceHistory(period.start, period.end, controller.signal);
    })().then((rows) => {
      if (active) setRecords(rows);
    }).catch((failure) => {
      if (active && !controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Não foi possível carregar o histórico.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false;controller.abort(); };
  }, [period.start, period.end, revision]);

  const drivers = useMemo(() => [...new Map(records.map((row) => [row.driverId, row.driver])).entries()].sort((a,b) => a[1].localeCompare(b[1], 'pt-BR')), [records]);
  const filtered = useMemo(() => records.filter((row) =>
    (!driver || row.driverId === driver) && (!status || row.success === (status === 'success')) && (!type || row.type === type)
    && normalize(`${row.client} ${row.address} ${row.code}`).includes(normalize(search.trim()))), [records, driver, status, type, search]);
  const summary = useMemo(() => summarizeAttendance(filtered), [filtered]);
  const byDriver = useMemo(() => {
    const groups = new Map<string, { name: string; rows: AttendanceRecord[] }>();
    for (const row of filtered) {
      const group = groups.get(row.driverId) || { name: row.driver, rows: [] };
      group.rows.push(row);groups.set(row.driverId, group);
    }
    return [...groups.entries()].map(([id, group]) => ({ id, name: group.name, ...summarizeAttendance(group.rows) }));
  }, [filtered]);
  function consult(event: React.FormEvent) {
    event.preventDefault();
    try { historyDateRange(start, end);setPeriodError('');setDriver('');setPeriod({ start, end });setRevision((value) => value+1); }
    catch (failure) { setPeriodError(failure instanceof Error ? failure.message : 'Confira o período.'); }
  }
  const field = 'mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm';
  return <section className="space-y-5 text-[#0F1B2D]" aria-label="Relatórios e histórico de atendimentos">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold">Relatórios & Histórico</h1><p className="mt-1 text-sm text-slate-600">Consulte os atendimentos por período e acompanhe os resultados da equipe.</p></div>
      <button type="button" disabled={loading} onClick={()=>setRevision((value)=>value+1)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50"><RotateCw size={16}/>Atualizar histórico</button>
    </header>
    <form onSubmit={consult} className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-sm font-semibold">Data inicial<input aria-label="Data inicial" type="date" value={start} onChange={(e)=>setStart(e.target.value)} required className={field}/></label>
        <label className="text-sm font-semibold">Data final<input aria-label="Data final" type="date" value={end} onChange={(e)=>setEnd(e.target.value)} required className={field}/></label>
        <button className="rounded-xl bg-[#0F1B2D] px-4 py-3 text-sm font-bold text-white">Consultar período</button>
      </div>
      {periodError && <p role="alert" className="mt-2 text-sm text-red-800">{periodError}</p>}
    </form>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[["Atendimentos",summary.total],["Concluídos",summary.completed],["Não realizados",summary.failed],["Tempo médio dos concluídos",minutesLabel(summary.average)]].map(([label,value])=><section key={label} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-600">{label}</p><strong className="mt-1 block text-2xl" data-history-stat={label}>{loading || error ? '—' : value}</strong></section>)}
    </div>
    <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="text-sm font-semibold"><span className="inline-flex items-center gap-1"><Search size={14}/>Cliente, endereço ou pedido</span><input aria-label="Buscar no histórico" value={search} onChange={(e)=>setSearch(e.target.value)} className={field} placeholder="Buscar atendimento"/></label>
      <label className="text-sm font-semibold">Motorista<select aria-label="Motorista do histórico" value={driver} onChange={(e)=>setDriver(e.target.value)} className={field}><option value="">Todos</option>{drivers.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label className="text-sm font-semibold">Resultado<select aria-label="Resultado do histórico" value={status} onChange={(e)=>setStatus(e.target.value)} className={field}><option value="">Todos</option><option value="success">Concluídos</option><option value="failed">Não realizados</option></select></label>
      <label className="text-sm font-semibold">Tipo<select aria-label="Tipo do histórico" value={type} onChange={(e)=>setType(e.target.value)} className={field}><option value="">Todos</option><option value="entrega">Entrega</option><option value="coleta">Coleta</option><option value="outros">Outros</option></select></label>
    </div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {loading ? <p role="status" className="p-6 text-center text-sm text-slate-600">Carregando histórico…</p> : !error && <>
      <p className="text-sm text-slate-600">{filtered.length} atendimento(s) encontrado(s) no período consultado.</p>
      {!filtered.length ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">Nenhum atendimento encontrado para esse período e esses filtros.</p> : <>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[850px] text-left text-sm"><caption className="sr-only">Atendimentos do período</caption><thead className="bg-slate-50 text-slate-600"><tr>{['Data / hora','Cliente / local','Tipo','Motorista','Resultado','Tempo','Motivo'].map((label)=><th key={label} className="p-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((row)=><tr key={row.id} data-attendance-id={row.id}>
            <td className="p-3 whitespace-nowrap">{new Date(row.completedAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</td>
            <td className="p-3 max-w-xs"><strong className="block break-words">{row.client}</strong><span className="text-xs text-slate-500">{row.code}</span></td>
            <td className="p-3">{attendanceTypeLabel(row.type)}{row.type==='outros' && row.description && <span className="block text-xs text-slate-500">{row.description}</span>}</td>
            <td className="p-3">{row.driver}</td><td className="p-3"><span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${row.success?'bg-emerald-50 text-emerald-800':'bg-red-50 text-red-800'}`}>{row.success?'Concluído':'Não realizado'}</span></td>
            <td className="p-3 whitespace-nowrap">{minutesLabel(row.minutes)}</td><td className="p-3 max-w-xs break-words">{row.success?'—':row.reason || 'Motivo não informado'}</td>
          </tr>)}</tbody></table>
        </div>
        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4"><h2 className="mb-3 text-lg font-bold">Resumo por motorista</h2><table className="w-full min-w-[550px] text-left text-sm"><thead className="text-slate-600"><tr>{['Motorista','Atendimentos','Concluídos','Não realizados','Tempo médio dos concluídos'].map((label)=><th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>{byDriver.map((row)=><tr key={row.id} className="border-t border-slate-100"><td className="p-2 font-semibold">{row.name}</td><td className="p-2">{row.total}</td><td className="p-2">{row.completed}</td><td className="p-2">{row.failed}</td><td className="p-2">{minutesLabel(row.average)}</td></tr>)}</tbody></table></section>
      </>}
    </>}
  </section>;
}
