import { semSinalHa } from '../../../features/inicio/resumoInicio';
import type { MotoristaDoInicio } from '../../../features/inicio/carregarInicio';
import { CAMPO } from '../../routing/nova-rota/estilos';

const BOTOES_ATE = 6;

/** Escolhe de quem são as paradas e o veículo que aparecem no mapa. */
export function MapDriverFilter({ motoristas, selecionado, onSelecionar }: { motoristas: MotoristaDoInicio[]; selecionado: string; onSelecionar: (id: string) => void }) {
  if (motoristas.length < 2) return null;
  if (motoristas.length > BOTOES_ATE) return (
    <select aria-label="Motorista no mapa" value={selecionado} onChange={e => onSelecionar(e.target.value)} className={CAMPO}>
      <option value="">Todos os motoristas</option>
      {motoristas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
    </select>
  );
  return (
    <div role="group" aria-label="Motorista no mapa" className="flex flex-wrap gap-2">
      {[{ id: '', nome: 'Todos', posicao: undefined as string | null | undefined }, ...motoristas.map(m => ({ id: m.id, nome: m.nome, posicao: m.localizacao_atualizada_em }))].map(m => {
        const ativo = m.id === selecionado;
        return (
          <button key={m.id} type="button" aria-pressed={ativo} onClick={() => onSelecionar(m.id)}
            className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors ${ativo ? 'border-navy-800 bg-navy-800 text-white' : 'border-[#B9C4D3] bg-white text-navy-800 hover:bg-slate-50'}`}>
            {m.id && <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${semSinalHa(m.posicao) === '' ? 'bg-[#22C55E]' : 'bg-slate-400'}`} />}
            <span className="truncate">{m.nome}</span>
          </button>
        );
      })}
    </div>
  );
}
