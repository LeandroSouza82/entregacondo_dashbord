import { minutos, type porMotorista } from '../../features/history/relatorio';
import { CARTAO } from '../routing/nova-rota/estilos';

const TITULO = 'px-2 pb-2.5 text-right text-[13px] font-semibold text-[#55657C]';
const CELULA = 'whitespace-nowrap border-t border-[#EEF1F5] px-2 py-3.5 text-right tabular-nums';

export function DriverTable({ linhas }: { linhas: ReturnType<typeof porMotorista> }) {
  return (
    <section aria-label="Por motorista" className={`${CARTAO} min-w-0 px-3 pb-2 pt-5`}>
      <h2 className="mx-2 mb-4 text-[17px] font-extrabold">Por motorista</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-[15px]">
          <thead><tr><th scope="col" className={`${TITULO} !text-left`}>Motorista</th><th scope="col" className={TITULO}>Total</th><th scope="col" className={TITULO}>Concluídos</th><th scope="col" className={TITULO}>Falhas</th><th scope="col" className={TITULO}>Média</th></tr></thead>
          <tbody>{linhas.map(l => (
            <tr key={l.id}><th scope="row" className="border-t border-[#EEF1F5] px-2 py-3.5 text-left font-bold">{l.nome}</th><td className={CELULA}>{l.total}</td><td className={CELULA}>{l.completed}</td><td className={CELULA}>{l.failed}</td><td className={CELULA}>{minutos(l.average)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}
