import { useMemo, useState } from 'react';
import { attendanceTypeLabel, type AttendanceRecord } from '../../features/history/attendanceHistory';
import { buscarAtendimentos, duracao } from '../../features/history/relatorio';
import { BOTAO_CLARO, CAMPO, CARTAO } from '../routing/nova-rota/estilos';

const POR_VEZ = 20;

export function AttendanceList({ registros }: { registros: AttendanceRecord[] }) {
  const [busca, setBusca] = useState('');
  const [resultado, setResultado] = useState<'' | 'ok' | 'falha'>('');
  const [limite, setLimite] = useState(POR_VEZ);
  const lista = useMemo(() => buscarAtendimentos(registros, busca, resultado), [registros, busca, resultado]);
  return (
    <section aria-label="Cada atendimento" className={`${CARTAO} px-4 pb-1 pt-5 sm:px-[22px]`}>
      <h2 className="mb-3 text-[17px] font-extrabold">Cada atendimento ({lista.length})</h2>
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row">
        <input aria-label="Buscar no histórico" value={busca} onChange={e => { setBusca(e.target.value); setLimite(POR_VEZ); }} placeholder="Buscar cliente, endereço ou código" className={CAMPO} />
        <select aria-label="Resultado do histórico" value={resultado} onChange={e => { setResultado(e.target.value as typeof resultado); setLimite(POR_VEZ); }} className={`${CAMPO} sm:!w-52`}><option value="">Todos os resultados</option><option value="ok">Concluídos</option><option value="falha">Não realizados</option></select>
      </div>
      {!lista.length && <p className="pb-4 text-[15px] text-[#55657C]">Nenhum atendimento com essa busca.</p>}
      <ul>
        {lista.slice(0, limite).map(r => (
          <li key={r.id} data-attendance-id={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#EEF1F5] py-4">
            <span className="flex min-w-0 flex-[2_1_240px] flex-col gap-0.5"><strong className="text-[15.5px]">{r.client}</strong><span className="text-sm text-[#55657C]">{r.address || r.code}</span>{!r.success && <span className="text-sm">Motivo: {r.reason || 'não informado'}</span>}</span>
            <span className="flex flex-[1_1_150px] flex-col gap-0.5 text-sm">{r.driver}<span className="text-[13px] text-[#55657C]">{new Date(r.completedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {duracao(r)} · {r.type === 'outros' && r.description ? r.description : attendanceTypeLabel(r.type)}</span></span>
            <span className={`rounded-full px-3 py-1.5 text-[13.5px] font-bold ${r.success ? 'bg-[#E6F4EA] text-[#14532D]' : 'bg-red-50 text-red-800'}`}>{r.success ? 'Concluído' : 'Não realizado'}</span>
          </li>
        ))}
      </ul>
      {lista.length > limite && <button type="button" onClick={() => setLimite(l => l + POR_VEZ)} className={`${BOTAO_CLARO} my-3 w-full`}>Mostrar mais ({lista.length - limite})</button>}
    </section>
  );
}
