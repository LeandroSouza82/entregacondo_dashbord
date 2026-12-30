import { semSinalHa } from '../../../features/inicio/resumoInicio';
import type { MotoristaDoInicio } from '../../../features/inicio/carregarInicio';
import type { EntregaDaLista } from '../../../features/deliveries/carregarEntregas';
import { StatusPill } from '../../common/StatusPill';

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** As paradas do motorista escolhido no mapa, com os mesmos números dos marcadores. */
export function DriverStops({ motorista, paradas }: { motorista: MotoristaDoInicio; paradas: EntregaDaLista[] }) {
  const sinal = semSinalHa(motorista.localizacao_atualizada_em);
  return (
    <div data-paradas-de={motorista.id} className="mt-4 border-t border-[#E5E9F0] px-5 pb-2 pt-4 sm:px-[22px]">
      <h3 className="text-[15px] font-extrabold">Paradas de {motorista.nome}</h3>
      <p className="mt-0.5 text-[13.5px] text-[#55657C]">{sinal === '' ? 'Online agora.' : sinal ? `Última posição enviada há ${sinal}.` : 'Ainda não enviou a posição.'}</p>
      {!paradas.length && <p className="py-3 text-[14.5px]">Nenhuma parada para hoje.</p>}
      <ol className="mt-1 divide-y divide-[#E5E9F0]">
        {paradas.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-800 text-sm font-extrabold text-white">{p.ordem_na_rota || i + 1}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <strong className="truncate text-[14.5px]">{p.destinatario_nome}</strong>
              <span className="truncate text-[13px] text-[#55657C]">{p.clientes_enderecos?.endereco_completo || 'Endereço não informado'}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <StatusPill status={p.status} />
              {p.data_hora_entrega && <span className="text-[12.5px] text-[#55657C]">{hora.format(new Date(p.data_hora_entrega))}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
