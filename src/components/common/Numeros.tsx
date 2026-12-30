export interface Numero { valor: string | number | undefined; nome: string; cor?: string }

/** Números grandes com o nome embaixo. Sem valor ainda: traço. */
export function Numeros({ itens }: { itens: Numero[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      {itens.map(n => (
        <div key={n.nome} className="flex flex-col-reverse justify-end py-1">
          <dt className="text-sm text-[#55657C]">{n.nome}</dt>
          <dd data-numero={n.nome} className={`text-[34px] font-extrabold leading-tight tracking-tight ${n.cor ?? ''}`}>{n.valor ?? '–'}</dd>
        </div>
      ))}
    </dl>
  );
}
