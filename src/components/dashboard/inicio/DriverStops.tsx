import { useState } from 'react';
import { semSinalHa } from '../../../features/inicio/resumoInicio';
import type { MotoristaDoInicio } from '../../../features/inicio/carregarInicio';
import type { EntregaDaLista } from '../../../features/deliveries/carregarEntregas';
import { statusGroup } from '../../../features/deliveries/deliveryList';
import { StatusPill } from '../../common/StatusPill';

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Altura fixa com rolagem: a tela não cresce, por mais paradas que o motorista tenha. */
function Lista({ nome, paradas }: { nome: string; paradas: EntregaDaLista[] }) {
  return (
    <ol tabIndex={0} aria-label={nome} className="mt-2 max-h-[300px] divide-y divide-[#E5E9F0] overflow-y-auto rounded-xl border border-[#E5E9F0] px-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-700">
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
  );
}

/** O que falta para o motorista escolhido no mapa. As finalizadas ficam guardadas até alguém pedir. */
export function DriverStops({ motorista, paradas }: { motorista: MotoristaDoInicio; paradas: EntregaDaLista[] }) {
  const [verFinalizadas, setVerFinalizadas] = useState(false);
  const sinal = semSinalHa(motorista.localizacao_atualizada_em);
  const faltam = paradas.filter(p => statusGroup(p.status) === 'a_caminho');
  const finalizadas = paradas.filter(p => statusGroup(p.status) !== 'a_caminho')
    .sort((a, b) => (b.data_hora_entrega ?? '').localeCompare(a.data_hora_entrega ?? '')); // a mais recente primeiro
  return (
    <div data-paradas-de={motorista.id} className="mt-4 border-t border-[#E5E9F0] px-5 pb-4 pt-4 sm:px-[22px]">
      <h3 className="text-[15px] font-extrabold">Paradas de {motorista.nome}</h3>
      <p className="mt-0.5 text-[13.5px] text-[#55657C]">{sinal === '' ? 'Online agora.' : sinal ? `Última posição enviada há ${sinal}.` : 'Ainda não enviou a posição.'}</p>
      {faltam.length > 0
        ? <Lista nome={`Faltam ${faltam.length}`} paradas={faltam} />
        : <p className="py-3 text-[14.5px]">{paradas.length ? 'Nenhuma parada em aberto agora.' : 'Nenhuma parada para hoje.'}</p>}
      {finalizadas.length > 0 && (
        <button type="button" aria-expanded={verFinalizadas} onClick={() => setVerFinalizadas(v => !v)} className="mt-1 min-h-11 text-sm font-bold text-terracotta-700 underline-offset-4 hover:underline">
          {verFinalizadas ? 'Esconder finalizadas' : `Ver finalizadas (${finalizadas.length})`}
        </button>
      )}
      {verFinalizadas && finalizadas.length > 0 && <Lista nome="Finalizadas" paradas={finalizadas} />}
    </div>
  );
}
