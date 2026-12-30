import type { ReactNode } from 'react';
import { CARTAO } from './estilos';
import { StepTitle } from './StepTitle';

export function RouteSummary({ inteligente, onInteligente, mapa, saida, condicoes, numeros, aviso, economia, acoes }: {
  inteligente: boolean;
  onInteligente: () => void;
  mapa: ReactNode;
  saida: ReactNode;
  condicoes?: ReactNode;
  numeros: { rotulo: string; valor: string }[];
  aviso: string;
  economia: boolean;
  acoes: ReactNode;
}) {
  return (
    <section className={`${CARTAO} overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-2.5 px-5 py-4">
        <StepTitle step={3}>Confira e envie</StepTitle>
        <button type="button" role="switch" aria-checked={inteligente} onClick={onInteligente} className="ml-auto flex min-h-11 items-center gap-2.5 text-sm font-bold text-navy-800">
          Rota inteligente
          <span aria-hidden="true" className={`flex h-[26px] w-[46px] rounded-full p-[3px] transition-colors ${inteligente ? 'justify-end bg-[#15803D]' : 'justify-start bg-[#7A899D]'}`}><span className="h-5 w-5 rounded-full bg-white" /></span>
        </button>
      </div>
      <div className="px-3 sm:px-5">{mapa}</div>
      <div className="space-y-4 p-5">
        {saida}
        {condicoes}
        <dl className="grid grid-cols-3 gap-3 border-t border-[#E5E9F0] pt-4 text-navy-800">
          {numeros.map(n => (
            <div key={n.rotulo} className="flex flex-col-reverse justify-end">
              <dd className="mt-0.5 text-[22px] font-extrabold leading-tight tracking-tight sm:text-[26px]">{n.valor}</dd>
              <dt className="text-[13px] text-[#55657C]">{n.rotulo}</dt>
            </div>
          ))}
        </dl>
        <p role="status" className={`text-sm font-semibold ${economia ? 'text-[#166534]' : 'text-[#55657C]'}`}>{aviso}</p>
        {acoes}
      </div>
    </section>
  );
}
