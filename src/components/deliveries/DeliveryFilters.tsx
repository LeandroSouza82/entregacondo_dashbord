import { RotateCw, Search } from 'lucide-react';
import type { PeriodKey, StatusGroup } from '../../features/deliveries/deliveryList';
import { CAMPO } from '../routing/nova-rota/estilos';

const PERIODOS: { id: PeriodKey; nome: string }[] = [
  { id: 'hoje', nome: 'Hoje' }, { id: 'ontem', nome: 'Ontem' }, { id: '7d', nome: '7 dias' }, { id: 'dia', nome: 'Outro dia' },
];
const SITUACOES: { id: StatusGroup; nome: string }[] = [
  { id: 'todas', nome: 'Todas' }, { id: 'a_caminho', nome: 'A caminho' }, { id: 'entregues', nome: 'Entregues' },
  { id: 'com_problema', nome: 'Com problema' }, { id: 'canceladas', nome: 'Canceladas' },
];

interface Props {
  busca: string; onBusca: (v: string) => void;
  periodo: PeriodKey; onPeriodo: (v: PeriodKey) => void;
  dia: string; hoje: string; onDia: (v: string) => void;
  situacao: StatusGroup; onSituacao: (v: StatusGroup) => void;
  totais: Record<StatusGroup, number>;
  carregando: boolean; onAtualizar: () => void;
}

export function DeliveryFilters(p: Props) {
  return (
    <>
      <label className="relative block">
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-4 h-[22px] w-[22px] text-[#55657C]" />
        <input value={p.busca} onChange={e => p.onBusca(e.target.value)} aria-label="Buscar entrega" placeholder="Buscar por cliente, endereço ou motorista"
          className={`${CAMPO} !h-[54px] !pl-[50px]`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Período" className="flex w-full rounded-xl bg-[#E5E9F0] p-1 sm:w-auto">
          {PERIODOS.map(o => (
            <button key={o.id} type="button" aria-pressed={p.periodo === o.id} onClick={() => p.onPeriodo(o.id)}
              className={`min-h-11 flex-1 whitespace-nowrap rounded-[9px] px-2 text-sm font-bold text-navy-800 sm:flex-none sm:px-4 ${p.periodo === o.id ? 'bg-white shadow-sm' : 'hover:bg-white/50'}`}>
              {o.nome}
            </button>
          ))}
        </div>
        {p.periodo === 'dia' && <input type="date" aria-label="Escolher o dia" max={p.hoje} value={p.dia} onChange={e => e.target.value && p.onDia(e.target.value)} className={`${CAMPO} sm:!w-44`} />}
        <button type="button" onClick={p.onAtualizar} disabled={p.carregando} className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-sm font-bold text-[#55657C] hover:text-navy-800 disabled:opacity-60 sm:ml-auto">
          <RotateCw aria-hidden="true" className={`h-[18px] w-[18px] ${p.carregando ? 'animate-spin' : ''}`} /> Atualizar
        </button>
      </div>
      <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-2">
        {SITUACOES.map(o => (
          <button key={o.id} type="button" aria-pressed={p.situacao === o.id} onClick={() => p.onSituacao(o.id)}
            className={`min-h-[46px] rounded-full border px-4 text-[14.5px] font-bold ${p.situacao === o.id ? 'border-navy-800 bg-navy-800 text-white' : 'border-[#B9C4D3] bg-white text-navy-800 hover:bg-slate-50'}`}>
            {o.nome} ({p.totais[o.id]})
          </button>
        ))}
      </div>
    </>
  );
}
