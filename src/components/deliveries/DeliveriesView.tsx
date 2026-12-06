import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronDown, Download, Inbox, Plus, RotateCw, Search, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import { StatusPill } from '../common/StatusPill';
import { receiptLabel } from '../dashboard/receiptLabels';
import {
  countByGroup, deliveriesCsv, filterDeliveries, paginate, periodStart, windowLabel,
  type DeliveryLike, type PeriodKey, type StatusGroup,
} from '../../features/deliveries/deliveryList';

const PAGE_SIZE = 20;
const MAX_ROWS = 2000;

const TABS: { id: StatusGroup; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'pendentes', label: 'Pendentes' },
  { id: 'em_transito', label: 'Em trânsito' },
  { id: 'entregues', label: 'Entregues' },
  { id: 'ocorrencias', label: 'Ocorrências' },
];
const PERIODS: { id: PeriodKey; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'todas', label: 'Todo o período' },
];
const KIND: Record<string, string> = { entrega: 'Entrega', coleta: 'Coleta', outros: 'Outros' };

type Driver = { id: string; nome: string };

function Select({ label, value, onChange, children, icon }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode; icon?: ReactNode }) {
  return (
    <label className="relative inline-flex items-center rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 focus-within:border-terracotta-600 focus-within:ring-2 focus-within:ring-terracotta-500/20">
      <span className="sr-only">{label}</span>
      {icon && <span className="pointer-events-none absolute left-3 text-slate-400">{icon}</span>}
      <select value={value} onChange={e => onChange(e.target.value)} className={`appearance-none bg-transparent py-2 pr-8 outline-none ${icon ? 'pl-9' : 'pl-3'}`}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-400" />
    </label>
  );
}

export function DeliveriesView({ onOpenNewDelivery, onOpenOptimizer }: { onOpenNewDelivery?: () => void; onOpenOptimizer?: () => void }) {
  const [rows, setRows] = useState<DeliveryLike[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [receivers, setReceivers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [revision, setRevision] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [group, setGroup] = useState<StatusGroup>('todas');
  const [driverId, setDriverId] = useState('');
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const companyId = await requireCompanyId();
        let query = supabase
          .from('entregas')
          .select('id,codigo_rastreio,destinatario_nome,unidade_apartamento,status,tipo_tarefa,motorista_id,janela_inicio,janela_fim,data_hora_entrega,created_at,clientes_enderecos(nome_identificador,endereco_completo)')
          .eq('empresa_id', companyId)
          .order('created_at', { ascending: false })
          .limit(MAX_ROWS + 1);
        const start = periodStart(period);
        if (start) query = query.gte('created_at', start);
        const [deliveryResult, driverResult] = await Promise.all([
          query,
          supabase.from('motoristas').select('id,nome').eq('empresa_id', companyId),
        ]);
        if (deliveryResult.error) throw deliveryResult.error;
        if (driverResult.error) throw driverResult.error;
        const loaded = (deliveryResult.data || []) as unknown as DeliveryLike[];
        const visible = loaded.slice(0, MAX_ROWS);

        const received: Record<string, string> = {};
        for (let i = 0; i < visible.length; i += 200) {
          const ids = visible.slice(i, i + 200).map(r => r.id);
          const receipts = await supabase
            .from('entrega_comprovantes')
            .select('entrega_id,recebedor_tipo,recebedor_nome')
            .eq('empresa_id', companyId)
            .in('entrega_id', ids);
          if (receipts.error) throw receipts.error;
          for (const receipt of receipts.data || []) {
            received[receipt.entrega_id] = receipt.recebedor_tipo === 'tentativa_falha'
              ? 'Ocorrência registrada'
              : [receiptLabel(receipt.recebedor_tipo), receipt.recebedor_nome].filter(Boolean).join(' · ');
          }
        }
        if (!active) return;
        setRows(visible);
        setTruncated(loaded.length > MAX_ROWS);
        setDrivers((driverResult.data || []) as Driver[]);
        setReceivers(received);
        setUpdatedAt(new Date());
      } catch (err) {
        console.warn('[DeliveriesView] Falha ao carregar entregas:', err);
        if (active) setError('Não foi possível carregar as entregas. Tente atualizar em instantes.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [period, revision]);

  // Qualquer filtro novo volta para a primeira página.
  const reset = <T,>(set: (value: T) => void) => (value: T) => { set(value); setPage(1); };

  const driverNames = useMemo(() => Object.fromEntries(drivers.map(d => [d.id, d.nome])), [drivers]);
  const withoutGroup = useMemo(() => filterDeliveries(rows, { driverId, kind, search }, driverNames), [rows, driverId, kind, search, driverNames]);
  const counts = useMemo(() => countByGroup(withoutGroup), [withoutGroup]);
  const filtered = useMemo(() => filterDeliveries(withoutGroup, { group }), [withoutGroup, group]);
  const view = paginate(filtered, page, PAGE_SIZE);

  function exportCsv() {
    const csv = deliveriesCsv(filtered, driverNames, receivers);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `entregas-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-5 text-navy-800">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight">Entregas</h1>
          <p className="mt-1 text-[13.5px] text-slate-500">Acompanhe, filtre e exporte as entregas e coletas da empresa.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={exportCsv} disabled={!filtered.length} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-bold hover:bg-slate-50 disabled:opacity-50">
            <Download className="h-4 w-4" /> Exportar CSV
          </button>
          {onOpenOptimizer && (
            <button type="button" onClick={onOpenOptimizer} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-bold hover:bg-slate-50">
              <Sparkles className="h-4 w-4 text-terracotta-600" /> Roteirizar hoje
            </button>
          )}
          {onOpenNewDelivery && (
            <button type="button" onClick={onOpenNewDelivery} className="inline-flex items-center gap-2 rounded-lg bg-terracotta-600 px-4 py-2.5 text-[13px] font-bold text-white shadow-sm hover:bg-terracotta-700">
              <Plus className="h-4 w-4" /> Nova entrega
            </button>
          )}
        </div>
      </header>

      <section className="overflow-hidden rounded-2xl border border-[#E5E9F0] bg-white">
        <div role="tablist" aria-label="Status" className="flex gap-1 overflow-x-auto border-b border-[#E5E9F0] px-3">
          {TABS.map(tab => {
            const active = group === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => reset(setGroup)(tab.id)}
                className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-[13.5px] font-bold ${active ? 'border-terracotta-600 text-navy-800' : 'border-transparent text-slate-500 hover:text-navy-800'}`}
              >
                {tab.label}
                <span className={`rounded-full px-2 py-0.5 text-[11.5px] ${active ? 'bg-terracotta-100 text-terracotta-800' : 'bg-slate-100 text-slate-500'}`}>
                  {loading ? '–' : counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 p-4">
          <label className="flex min-w-[240px] flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 focus-within:border-terracotta-600 focus-within:ring-2 focus-within:ring-terracotta-500/20 md:max-w-xs">
            <Search className="h-4 w-4 text-slate-400" />
            <input value={search} onChange={e => reset(setSearch)(e.target.value)} aria-label="Buscar entregas" placeholder="Código, cliente, endereço ou motorista" className="w-full bg-transparent text-[13px] outline-none" />
          </label>
          <Select label="Período" value={period} onChange={v => reset(setPeriod)(v as PeriodKey)} icon={<CalendarDays className="h-4 w-4" />}>
            {PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
          <Select label="Motorista" value={driverId} onChange={reset(setDriverId)}>
            <option value="">Todos os motoristas</option>
            <option value="sem_motorista">Sem motorista</option>
            {drivers.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </Select>
          <Select label="Tipo" value={kind} onChange={reset(setKind)}>
            <option value="">Entregas e coletas</option>
            <option value="entrega">Só entregas</option>
            <option value="coleta">Só coletas</option>
            <option value="outros">Outros</option>
          </Select>
          <div className="ml-auto flex items-center gap-2 text-xs text-slate-500">
            {updatedAt && <span>Atualizado às {updatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>}
            <button type="button" onClick={() => setRevision(r => r + 1)} disabled={loading} aria-label="Atualizar entregas" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-60">
              <RotateCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && <p role="alert" className="mx-4 mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {truncated && <p role="status" className="mx-4 mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Mostrando as {MAX_ROWS} mais recentes deste período. Escolha um período menor para ver as demais.</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[13px]">
            <thead className="border-y border-[#E5E9F0] bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                {['Código', 'Cliente e endereço', 'Motorista', 'Criada em', 'Janela', 'Status', 'Recebido por'].map(h => (
                  <th key={h} scope="col" className="whitespace-nowrap px-4 py-2.5 font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !rows.length
                ? Array.from({ length: 6 }, (_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 7 }, (__, j) => (
                        <td key={j} className="px-4 py-4"><div className="h-3.5 animate-pulse rounded bg-slate-100" style={{ width: `${50 + ((i + j) % 4) * 12}%` }} /></td>
                      ))}
                    </tr>
                  ))
                : view.items.map(row => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-[12.5px] font-bold">{row.codigo_rastreio}</span>
                        <span className="mt-0.5 block text-[11.5px] text-slate-500">{KIND[row.tipo_tarefa] || row.tipo_tarefa}</span>
                      </td>
                      <td className="max-w-[320px] px-4 py-3.5">
                        <span className="block font-bold">
                          {row.destinatario_nome}
                          {row.unidade_apartamento && <span className="font-medium text-slate-500"> · {row.unidade_apartamento}</span>}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500" title={row.clientes_enderecos?.endereco_completo || undefined}>
                          {row.clientes_enderecos?.endereco_completo || 'Endereço não informado'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                        {row.motorista_id ? driverNames[row.motorista_id] || 'Motorista vinculado' : <span className="text-slate-400">Sem motorista</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{dateFormat.format(new Date(row.created_at))}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{windowLabel(row)}</td>
                      <td className="px-4 py-3.5"><StatusPill status={row.status} /></td>
                      <td className="px-4 py-3.5 text-slate-600">{receivers[row.id] || '—'}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
          {!loading && !error && filtered.length === 0 && (
            <div className="mx-auto max-w-sm px-4 py-14 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 text-slate-400"><Inbox className="h-6 w-6" /></span>
              <h2 className="mt-3 text-sm font-bold">{rows.length ? 'Nenhuma entrega com esses filtros' : 'Nenhuma entrega neste período'}</h2>
              <p className="mt-1 text-xs text-slate-500">{rows.length ? 'Ajuste a busca, o status ou os filtros acima.' : 'Crie uma rota ou escolha um período maior.'}</p>
            </div>
          )}
        </div>

        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-[#E5E9F0] px-4 py-3 text-[13px] text-slate-500">
            <span>Mostrando {view.from}–{view.to} de {filtered.length}</span>
            <div className="ml-auto flex items-center gap-1.5">
              <button type="button" onClick={() => setPage(view.page - 1)} disabled={view.page <= 1} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">Anterior</button>
              <span className="px-2 font-semibold text-slate-700">{view.page} de {view.pages}</span>
              <button type="button" onClick={() => setPage(view.page + 1)} disabled={view.page >= view.pages} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
