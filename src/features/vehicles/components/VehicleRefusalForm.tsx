import { MotivoChips } from '../../../components/common/MotivoChips';
import { CAMPO, ROTULO } from '../../../components/routing/nova-rota/estilos';
import { alternarMotivo, ITENS_RECUSA, type ItensRecusados } from '../services/motivosRecusa';

/** O que está errado, item por item. O motorista só refaz o que for marcado aqui. */
export function VehicleRefusalForm({ itens, observacao, onItens, onObservacao }: {
  itens: ItensRecusados; observacao: string; onItens: (i: ItensRecusados) => void; onObservacao: (t: string) => void;
}) {
  return (
    <section aria-label="O que precisa corrigir" className="flex flex-col gap-1 rounded-xl border border-red-200 bg-red-50/60 p-4 text-navy-800">
      <h4 className="text-[15.5px] font-extrabold">O que precisa corrigir?</h4>
      <p className="mb-2 text-sm text-[#55657C]">Toque no motivo. O motorista só refaz o que você marcar.</p>
      {ITENS_RECUSA.map(({ id, nome, motivos }) => (
        <div key={id} data-item-recusa={id} className="flex flex-col gap-2 border-t border-red-100 py-3">
          <strong className="text-[14.5px]">{nome}</strong>
          <MotivoChips rotulo={nome} motivos={motivos} marcado={m => itens[id] === m} onTocar={m => onItens(alternarMotivo(itens, id, m))} />
        </div>
      ))}
      <label className={`${ROTULO} border-t border-red-100 pt-3`}>Quer explicar melhor? (opcional)
        <textarea id="vehicle-rejection-reason" rows={2} maxLength={500} value={observacao} onChange={e => onObservacao(e.target.value)} placeholder="Ex.: tire a foto de dia, com a moto inteira" className={`${CAMPO} !h-auto py-3`} />
      </label>
    </section>
  );
}
