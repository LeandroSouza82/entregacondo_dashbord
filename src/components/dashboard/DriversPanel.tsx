import type { Database } from "../../types/database";
type Driver = Database["public"]["Tables"]["motoristas"]["Row"];
export interface DriverProgress {
  driver: Driver;
  total: number;
  completed: number;
  next: string;
  active: boolean;
}

const AVATARS = [
  { bg: "bg-terracotta-100", fg: "text-terracotta-800", bar: "bg-terracotta-600" },
  { bg: "bg-navy-100", fg: "text-navy-700", bar: "bg-navy-500" },
  { bg: "bg-emerald-50", fg: "text-emerald-800", bar: "bg-emerald-600" },
  { bg: "bg-slate-100", fg: "text-slate-700", bar: "bg-slate-500" },
];

export function DriversPanel({
  rows,
  onAssign,
}: {
  rows: DriverProgress[];
  onAssign?: () => void;
}) {
  return (
    <section className="flex h-full flex-col rounded-2xl border border-[#E5E9F0] bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[15.5px] font-bold text-navy-800">Motoristas</h2>
        <button type="button" onClick={onAssign} className="text-[13px] font-bold text-terracotta-700 hover:text-terracotta-800">
          Atribuir rota
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        {rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
            <p className="text-sm font-bold text-navy-800">Nenhum motorista ativo</p>
            <p className="mt-1 text-xs text-slate-500">Convide motoristas em Motoristas para começar a distribuir rotas.</p>
          </div>
        ) : (
          rows.map(({ driver, total, completed, next, active }, index) => {
            const tone = AVATARS[index % AVATARS.length];
            const initials = driver.nome
              .split(/\s+/)
              .filter(Boolean)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();
            return (
              <div key={driver.id} className="rounded-xl border border-slate-100 p-3.5">
                <div className="flex items-center gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${tone.bg} ${tone.fg}`}>
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[13.5px] font-bold text-navy-800">{driver.nome}</h3>
                    <p className="truncate text-xs text-slate-500">
                      {driver.veiculo_modelo || "Veículo não informado"} · {total} {total === 1 ? "tarefa" : "tarefas"}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${active ? "bg-terracotta-50 text-terracotta-800" : "bg-emerald-50 text-emerald-800"}`}>
                    {active ? "Em rota" : "Disponível"}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${total ? (completed / total) * 100 : 0}%` }} />
                  </div>
                  <strong className="text-xs text-slate-700">
                    {completed} de {total}
                  </strong>
                </div>
                <p className="mt-2 truncate text-xs text-slate-500" title={next || undefined}>
                  {next ? `Próxima: ${next}` : "Sem parada pendente"}
                </p>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
