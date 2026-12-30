import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ObservationSheet } from './ObservationSheet';

/** Caixa de texto livre com a setinha que abre a lista de observações prontas. */
export function ObservationField({ valor, onChange }: { valor: string; onChange: (valor: string) => void }) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const texto = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const campo = texto.current;
    if (!campo) return;
    campo.style.height = 'auto';
    campo.style.height = `${campo.scrollHeight}px`;
  }, [valor]);

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13.5px] font-bold text-navy-800">Observação para o motorista</label>
      <div className="flex min-h-12 overflow-hidden rounded-[10px] border border-[#B9C4D3] bg-white focus-within:ring-[3px] focus-within:ring-terracotta-400">
        <button type="button" onClick={() => setAberto(v => !v)} aria-expanded={aberto} aria-label="Abrir lista de observações"
          className="flex w-[50px] shrink-0 items-center justify-center border-r border-[#D3DBE6] bg-surface text-navy-800 hover:bg-[#E5E9F0]">
          <ChevronDown className="h-[22px] w-[22px]" />
        </button>
        <textarea ref={texto} id={id} name="observacao_motorista_ec" rows={1} autoComplete="off" value={valor} onChange={e => onChange(e.target.value)}
          placeholder="Escolha na setinha ou escreva"
          className="min-w-0 flex-1 resize-none border-0 bg-white px-3.5 py-3 text-[15px] font-medium leading-[22px] text-navy-800 placeholder:text-[#66758C] focus:outline-none" />
      </div>
      {aberto && <ObservationSheet valor={valor} onChange={onChange} onClose={() => setAberto(false)} />}
    </div>
  );
}
