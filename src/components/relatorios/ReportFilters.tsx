import { CAMPO, ROTULO } from '../routing/nova-rota/estilos';

export type PeriodoRelatorio = 'sete' | 'trinta' | 'datas';
const PERIODOS: { id: PeriodoRelatorio; nome: string }[] = [{ id: 'sete', nome: '7 dias' }, { id: 'trinta', nome: '30 dias' }, { id: 'datas', nome: 'Escolher datas' }];

interface Props {
  periodo: PeriodoRelatorio; onPeriodo: (p: PeriodoRelatorio) => void;
  de: string; ate: string; hoje: string; onDatas: (de: string, ate: string) => void;
  motorista: string; motoristas: [string, string][]; onMotorista: (id: string) => void;
  tipo: string; onTipo: (tipo: string) => void;
}

export function ReportFilters(p: Props) {
  return (
    <div className="flex flex-wrap items-end gap-3.5">
      <div role="group" aria-label="Período" className="flex w-full rounded-xl bg-[#E5E9F0] p-1 sm:w-auto">
        {PERIODOS.map(o => (
          <button key={o.id} type="button" aria-pressed={p.periodo === o.id} onClick={() => p.onPeriodo(o.id)}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-[9px] px-3 text-sm font-bold text-navy-800 sm:flex-none sm:px-4 ${p.periodo === o.id ? 'bg-white shadow-sm' : 'hover:bg-white/50'}`}>{o.nome}</button>
        ))}
      </div>
      {p.periodo === 'datas' && (
        <div className="flex w-full gap-2.5 sm:w-auto">
          <label className={`${ROTULO} min-w-0 flex-1`}>De<input type="date" max={p.hoje} value={p.de} onChange={e => { const v = e.target.value; if (v) p.onDatas(v, v > p.ate ? v : p.ate); }} className={CAMPO} /></label>
          <label className={`${ROTULO} min-w-0 flex-1`}>Até<input type="date" max={p.hoje} value={p.ate} onChange={e => { const v = e.target.value; if (v) p.onDatas(v < p.de ? v : p.de, v); }} className={CAMPO} /></label>
        </div>
      )}
      <label className={`${ROTULO} min-w-0 flex-1 sm:w-44 sm:flex-none`}>Motorista
        <select aria-label="Motorista do histórico" value={p.motorista} onChange={e => p.onMotorista(e.target.value)} className={CAMPO}><option value="">Todos</option>{p.motoristas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select>
      </label>
      <label className={`${ROTULO} min-w-0 flex-1 sm:w-44 sm:flex-none`}>Tipo de serviço
        <select aria-label="Tipo do histórico" value={p.tipo} onChange={e => p.onTipo(e.target.value)} className={CAMPO}><option value="">Todos</option><option value="entrega">Entrega</option><option value="coleta">Coleta</option><option value="outros">Outros</option></select>
      </label>
    </div>
  );
}
