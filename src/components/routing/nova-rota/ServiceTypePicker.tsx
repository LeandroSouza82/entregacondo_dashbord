import { CAMPO, ROTULO, TIPOS, type TipoTarefa } from './estilos';

export function ServiceTypePicker({ valor, onChange }: { valor: TipoTarefa; onChange: (tipo: TipoTarefa) => void }) {
  return (
    <div role="group" aria-label="Tipo de serviço" className="flex w-full rounded-[10px] bg-[#EEF1F5] p-[3px] sm:ml-auto sm:w-auto">
      {(Object.keys(TIPOS) as TipoTarefa[]).map(tipo => (
        <button key={tipo} type="button" onClick={() => onChange(tipo)} aria-pressed={tipo === valor}
          className={`min-h-11 flex-1 rounded-lg px-3.5 text-[13.5px] font-bold transition-colors sm:flex-none ${tipo === valor ? TIPOS[tipo].ativo : TIPOS[tipo].inativo}`}>
          {TIPOS[tipo].nome}
        </button>
      ))}
    </div>
  );
}

const SUGESTOES = ['Registro de Ata', 'Registro de Convenção', 'Leitura de Água', 'Leitura de Gás', 'Assinatura Notarial', 'Reconhecimento de Firma', 'Vistoria Predial'];

export function OtherServiceField({ valor, onChange }: { valor: string; onChange: (valor: string) => void }) {
  return (
    <div className="space-y-2">
      <label className={ROTULO}>
        Qual é o serviço?
        <input name="especificacao_outro_ec" autoComplete="off" value={valor} onChange={e => onChange(e.target.value)} placeholder="Ex.: vistoria técnica" className={CAMPO} />
      </label>
      <div className="flex flex-wrap gap-2">
        {SUGESTOES.map(s => (
          <button key={s} type="button" onClick={() => onChange(s)} aria-pressed={s === valor} className={`min-h-10 rounded-full border px-3.5 text-[13px] font-bold ${s === valor ? 'border-[#8250C8] bg-[#8250C8] text-white' : 'border-[#B9C4D3] bg-white text-navy-800 hover:bg-slate-50'}`}>{s}</button>
        ))}
      </div>
    </div>
  );
}
