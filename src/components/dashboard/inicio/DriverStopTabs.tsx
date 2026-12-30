import type { StatusGroup } from '../../../features/deliveries/deliveryList';

export type AbaDeParadas = Extract<StatusGroup, 'a_caminho' | 'entregues' | 'com_problema'>;

const ABAS: { id: AbaDeParadas; nome: string; cor: string }[] = [
  { id: 'a_caminho', nome: 'Faltam', cor: 'text-navy-800' },
  { id: 'entregues', nome: 'Entregues', cor: 'text-[#166534]' },
  { id: 'com_problema', nome: 'Com problema', cor: 'text-red-800' },
];

/** Sempre os três, no mesmo lugar, para qualquer motorista: só os números mudam. */
export function DriverStopTabs({ aba, totais, onAba }: { aba: AbaDeParadas; totais: Record<AbaDeParadas, number>; onAba: (aba: AbaDeParadas) => void }) {
  return (
    <div role="group" aria-label="Quais paradas mostrar" className="mt-3 grid grid-cols-3 gap-[3px] rounded-[10px] bg-[#EEF1F5] p-[3px]">
      {ABAS.map(({ id, nome, cor }) => (
        <button key={id} type="button" aria-pressed={id === aba} onClick={() => onAba(id)}
          className={`flex min-h-14 flex-col items-center justify-center rounded-lg px-1 transition-colors ${id === aba ? 'bg-white shadow-sm' : 'hover:bg-white/60'}`}>
          <span className={`text-[17px] font-extrabold leading-tight ${totais[id] ? cor : 'text-[#55657C]'}`}>{totais[id]}</span>
          <span className={`text-[13px] font-bold ${id === aba ? 'text-navy-800' : 'text-[#55657C]'}`}>{nome}</span>
        </button>
      ))}
    </div>
  );
}
