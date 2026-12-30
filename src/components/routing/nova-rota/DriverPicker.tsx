import { ObterIconeVeiculo } from '../../../assets/icons/vehicles/VehicleIcons';
import { CARTAO } from './estilos';
import { StepTitle } from './StepTitle';

export interface MotoristaOpcao {
  id: string;
  nome: string;
  veiculo: string;
  veiculoTipo?: string | null;
  status: string;
}

const situacao = (status: string) => {
  const texto = status.replaceAll('_', ' ').toLocaleLowerCase('pt-BR').replace('disponivel', 'disponível');
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1);
};

export function DriverPicker({ motoristas, selecionado, onSelecionar }: {
  motoristas: MotoristaOpcao[];
  selecionado: string;
  onSelecionar: (id: string) => void;
}) {
  return (
    <section className={`${CARTAO} space-y-3.5 p-5`}>
      <StepTitle step={1}>Quem vai fazer a rota?</StepTitle>
      {motoristas.length === 0 && <p className="text-sm text-[#55657C]">Nenhum motorista ativo. Convide ou aprove alguém em Motoristas.</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
        {motoristas.map(m => {
          const ativo = m.id === selecionado;
          return (
            <button key={m.id} type="button" onClick={() => onSelecionar(m.id)} aria-pressed={ativo}
              className={`min-h-16 min-w-0 rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors ${ativo ? 'border-navy-800 bg-surface' : 'border-[#E5E9F0] bg-white hover:border-slate-300'}`}>
              <span className="block truncate text-sm font-bold text-navy-800">{m.nome}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-[#55657C]">
                <ObterIconeVeiculo tipo={m.veiculoTipo || m.veiculo} size={15} />
                <span className="truncate">{situacao(m.status)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
