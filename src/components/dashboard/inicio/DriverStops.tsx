import { useState } from 'react';
import { semSinalHa } from '../../../features/inicio/resumoInicio';
import type { MotoristaDoInicio } from '../../../features/inicio/carregarInicio';
import type { EntregaDaLista } from '../../../features/deliveries/carregarEntregas';
import { AGUARDANDO_ACEITE, countByGroup, statusGroup } from '../../../features/deliveries/deliveryList';
import { DriverStopTabs, type AbaDeParadas } from './DriverStopTabs';

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const VAZIO: Record<AbaDeParadas, string> = {
  a_caminho: 'Nenhuma parada em aberto agora.', entregues: 'Nenhuma entrega concluída ainda.', com_problema: 'Nenhum problema. Tudo certo por aqui.',
};
const maisRecente = (a: EntregaDaLista, b: EntregaDaLista) => (b.data_hora_entrega ?? '').localeCompare(a.data_hora_entrega ?? '');

/** As paradas do motorista escolhido no mapa. A altura é fixa: com muitas paradas, a lista rola e a tela não cresce. */
export function DriverStops({ motorista, paradas, motivos }: { motorista: MotoristaDoInicio; paradas: EntregaDaLista[]; motivos: Record<string, string> }) {
  const [escolhida, setEscolhida] = useState<AbaDeParadas | null>(null); // continua valendo ao trocar de motorista
  const sinal = semSinalHa(motorista.localizacao_atualizada_em);
  const totais = countByGroup(paradas);
  const aba = escolhida ?? (totais.a_caminho || !paradas.length ? 'a_caminho' : totais.entregues ? 'entregues' : 'com_problema');
  const lista = paradas.filter(p => statusGroup(p.status) === aba);
  if (aba !== 'a_caminho') lista.sort(maisRecente);
  return (
    <div data-paradas-de={motorista.id} className="mt-4 border-t border-[#E5E9F0] px-5 pb-4 pt-4 sm:px-[22px]">
      <h3 className="text-[15px] font-extrabold">Paradas de {motorista.nome}</h3>
      <p className="mt-0.5 text-[13.5px] text-[#55657C]">{sinal === '' ? 'Online agora.' : sinal ? `Última posição enviada há ${sinal}.` : 'Ainda não enviou a posição.'}</p>
      <DriverStopTabs aba={aba} totais={totais} onAba={setEscolhida} />
      {!lista.length && <p className="py-4 text-[14.5px]">{paradas.length ? VAZIO[aba] : 'Nenhuma parada para hoje.'}</p>}
      {lista.length > 0 && (
        <ol key={`${motorista.id}-${aba}`} tabIndex={0} aria-label={`Paradas de ${motorista.nome}`} className="mt-2 max-h-[300px] divide-y divide-[#E5E9F0] overflow-y-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-700">
          {lista.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 py-3 pr-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-800 text-sm font-extrabold text-white">{p.ordem_na_rota || i + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <strong className="truncate text-[14.5px]">{p.destinatario_nome}</strong>
                {aba === 'com_problema' && motivos[p.id]
                  ? <span className="text-[13px] font-semibold text-red-800">{motivos[p.id]}</span>
                  : <span className="truncate text-[13px] text-[#55657C]">{p.clientes_enderecos?.endereco_completo || 'Endereço não informado'}</span>}
              </span>
              {p.status === AGUARDANDO_ACEITE && <span className="shrink-0 text-[13px] font-semibold text-amber-900">Esperando aceitar</span>}
              {p.data_hora_entrega && <span className="shrink-0 text-[13px] text-[#55657C]">{hora.format(new Date(p.data_hora_entrega))}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
