/** Motivos prontos para tocar. */
export function MotivoChips({ rotulo, motivos, marcado, onTocar }: { rotulo: string; motivos: string[]; marcado: (m: string) => boolean; onTocar: (m: string) => void }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-2">
      {motivos.map(m => (
        <button key={m} type="button" aria-pressed={marcado(m)} onClick={() => onTocar(m)}
          className={`min-h-11 rounded-full border px-3.5 text-[14px] font-semibold ${marcado(m) ? 'border-red-800 bg-red-800 text-white' : 'border-[#B9C4D3] bg-white text-navy-800 hover:bg-slate-50'}`}>{m}</button>
      ))}
    </div>
  );
}
