import type { Database } from "../../types/database";
import { StatusPill } from "../common/StatusPill";
export { deliveryStatus } from "./deliveryStatus";

export type TodayDelivery = Database["public"]["Tables"]["entregas"]["Row"] & {
  clientes_enderecos?:
    | Database["public"]["Tables"]["clientes_enderecos"]["Row"]
    | null;
};

export function TodayDeliveriesTable({
  rows,
  drivers,
  receivers,
}: {
  rows: TodayDelivery[];
  drivers: Record<string, string>;
  receivers: Record<string, string>;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-[13px]">
        <thead className="border-y border-[#E5E9F0] bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            {["Cliente", "Endereço", "Motorista", "Observação", "Status", "Recebido por"].map((h) => (
              <th className="whitespace-nowrap px-4 py-2.5 font-bold" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((d) => (
            <tr key={d.id} className="hover:bg-slate-50/70">
              <td className="px-4 py-3.5">
                <strong className="block font-bold text-navy-800">{d.destinatario_nome}</strong>
                <span className="text-xs text-slate-500">{d.unidade_apartamento || d.codigo_rastreio}</span>
              </td>
              <td className="px-4 py-3.5 text-slate-600">
                {d.clientes_enderecos?.endereco_completo || "Endereço não informado"}
              </td>
              <td className="px-4 py-3.5 text-slate-600">
                {d.motorista_id ? drivers[d.motorista_id] || "Motorista vinculado" : "—"}
              </td>
              <td className="max-w-48 px-4 py-3.5 text-slate-600">{d.observacoes_gestor || "—"}</td>
              <td className="px-4 py-3.5">
                <StatusPill status={d.status} />
              </td>
              <td className="px-4 py-3.5 text-slate-600">{receivers[d.id] || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="py-12 text-center text-sm text-slate-500">Nenhuma entrega para este filtro.</p>
      )}
    </div>
  );
}
