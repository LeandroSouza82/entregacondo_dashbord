import { useState } from 'react';
import type { Barra } from '../../features/history/relatorio';
import { CARTAO } from '../routing/nova-rota/estilos';

const texto = (b: Barra) => `${b.titulo}: ${b.total} ${b.total === 1 ? 'atendimento' : 'atendimentos'}, ${b.concluidos} ${b.concluidos === 1 ? 'concluído' : 'concluídos'}, ${b.falhas} ${b.falhas === 1 ? 'não realizado' : 'não realizados'}.`;

export function DayChart({ barras }: { barras: Barra[] }) {
  const [marcada, setMarcada] = useState('');
  const maior = Math.max(1, ...barras.map(b => b.total)), numeros = barras.length <= 12;
  const atual = barras.find(b => b.chave === marcada);
  return (
    <section aria-label="Atendimentos no período" className={`${CARTAO} px-4 py-5 sm:px-[22px]`}>
      <h2 className="text-[17px] font-extrabold">Atendimentos no período</h2>
      <p role="status" className="mb-3.5 mt-1 min-h-10 text-sm text-[#55657C] sm:min-h-5">{atual ? texto(atual) : 'Passe o mouse ou toque em uma barra para ver os detalhes.'}</p>
      <div className="flex h-[190px] items-end gap-0.5 border-b border-[#B9C4D3]">
        {barras.map(b => (
          <button key={b.chave} type="button" data-barra={b.total} aria-label={texto(b)} onMouseEnter={() => setMarcada(b.chave)} onFocus={() => setMarcada(b.chave)} onClick={() => setMarcada(b.chave)} onMouseLeave={() => setMarcada('')}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 text-[13px] font-bold text-navy-800">
            {numeros && b.total > 0 && b.total}
            <span className={`block w-[70%] max-w-6 rounded-t ${marcada === b.chave ? 'bg-navy-800' : 'bg-navy-500'}`} style={{ height: Math.round(b.total / maior * 150) }} />
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-0.5">{barras.map(b => <span key={b.chave} className="flex min-w-0 flex-1 justify-center whitespace-nowrap text-xs text-[#55657C]">{b.eixo}</span>)}</div>
    </section>
  );
}
