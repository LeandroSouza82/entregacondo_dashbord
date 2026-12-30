/** Aparece só quando alguma parada tem horário ou coleta vinculada. */
export function PlanningConditions({ saida, onSaida, onAgora, onRecalcular, mensagem }: {
  saida: string;
  onSaida: (valor: string) => void;
  onAgora: () => void;
  onRecalcular: () => void;
  mensagem: string;
}) {
  return (
    <section aria-label="Planejamento com condições" className="space-y-2.5 rounded-xl bg-surface p-4 text-sm text-navy-800">
      <label className="flex flex-wrap items-center gap-2 font-bold">
        Saída prevista (horário de Brasília)
        <input type="datetime-local" value={saida} onChange={e => onSaida(e.target.value)} className="h-11 rounded-[10px] border border-[#B9C4D3] bg-white px-2.5 font-medium" />
      </label>
      <div className="flex flex-wrap gap-x-5">
        <button type="button" onClick={onAgora} className="min-h-11 font-bold underline underline-offset-4">Usar horário de agora</button>
        <button type="button" onClick={onRecalcular} className="min-h-11 font-bold underline underline-offset-4">Recalcular horários</button>
      </div>
      <p role="status">{mensagem}</p>
    </section>
  );
}
