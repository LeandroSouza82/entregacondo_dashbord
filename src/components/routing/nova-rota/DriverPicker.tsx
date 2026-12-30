import { ObterIconeVeiculo } from '../../../assets/icons/vehicles/VehicleIcons';
import { BellOff } from 'lucide-react';
import { semSinalHa } from '../../../features/inicio/resumoInicio';
import type { SinalDoMotorista } from '../../../features/routes/services/useSinalDosMotoristas';
import { CARTAO } from './estilos';
import { StepTitle } from './StepTitle';

export interface MotoristaOpcao {
  id: string;
  nome: string;
  veiculo: string;
  veiculoTipo?: string | null;
  status: string;
}

/** Diz se já tem rota e quando o app deu sinal. Nenhum dos dois impede o envio. */
const situacao = (status: string) => /em.rota/i.test(status) ? 'Com rota' : 'Sem rota';
const ultimoSinal = (posicaoEm: string | null | undefined) => {
  const ha = semSinalHa(posicaoEm);
  return ha === '' ? 'Online agora' : ha ? `Última posição há ${ha}` : 'Ainda não enviou a posição';
};

export function DriverPicker({ motoristas, sinais, selecionado, onSelecionar }: {
  motoristas: MotoristaOpcao[];
  sinais: Record<string, SinalDoMotorista>;
  selecionado: string;
  onSelecionar: (id: string) => void;
}) {
  const escolhido = motoristas.find(m => m.id === selecionado);
  const semAviso = escolhido && sinais[escolhido.id]?.avisosLigados === false;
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
                <span className="truncate">{situacao(sinais[m.id]?.status || m.status)}</span>
              </span>
              {sinais[m.id] && (
                <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-[#55657C]">
                  <span aria-hidden="true" className={`mx-[3.5px] h-2 w-2 shrink-0 rounded-full ${semSinalHa(sinais[m.id].localizacaoEm) === '' ? 'bg-[#22C55E]' : 'bg-slate-400'}`} />
                  <span className="truncate">{ultimoSinal(sinais[m.id].localizacaoEm)}</span>
                </span>
              )}
              {sinais[m.id]?.avisosLigados === false && (
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900"><BellOff aria-hidden="true" className="h-3.5 w-3.5" />Avisos desligados</span>
              )}
            </button>
          );
        })}
      </div>
      {semAviso ? (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-[14px] text-amber-900">
          <strong>O celular de {escolhido.nome} não vai tocar.</strong> Você pode enviar, e a rota aparece quando ele abrir o app. Avise pelo WhatsApp. Para ligar, no app: Perfil, Avisos de rota.
        </p>
      ) : motoristas.length > 0 && <p className="text-[13.5px] text-[#55657C]">Pode enviar mesmo com o app do motorista fechado. A rota fica esperando por ele.</p>}
    </section>
  );
}
