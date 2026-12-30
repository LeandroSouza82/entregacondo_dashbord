import { useMemo, useState } from 'react';
import type { Frota } from '../../../features/inicio/carregarInicio';
import { faltaResolver, paradasDoMapa, veiculosNoMapa } from '../../../features/inicio/resumoInicio';
import { obterPontoPartidaPadrao } from '../../../features/routes/services/routeOptimization';
import type { EntregaDaLista } from '../../../features/deliveries/carregarEntregas';
import { MapStyleSelector } from '../../routing/MapStyleSelector';
import { RouteMap } from '../../routing/RouteMap';
import { DEFAULT_MAP_STYLE } from '../../routing/mapStyles';
import { DriverStops } from './DriverStops';
import { MapDriverFilter } from './MapDriverFilter';
import { CARTAO } from '../../routing/nova-rota/estilos';

const LEGENDA = [['bg-blue-700', 'A caminho'], ['bg-green-700', 'Entregue'], ['bg-red-600', 'Com problema']];

export function LiveMap({ frota, paradas, motivos, motoristaId, onMotorista }: { frota: Frota; paradas: EntregaDaLista[]; motivos: Record<string, string>; motoristaId: string; onMotorista: (id: string) => void }) {
  const [estilo, setEstilo] = useState(DEFAULT_MAP_STYLE);
  const [partida] = useState(obterPontoPartidaPadrao);
  const veiculos = useMemo(() => veiculosNoMapa(frota).filter(v => !motoristaId || v.id === motoristaId), [frota, motoristaId]);
  const escolhido = frota.motoristas.find(m => m.id === motoristaId);
  const visiveis = useMemo(() => motoristaId ? paradas.filter(p => p.motorista_id === motoristaId) : paradas, [paradas, motoristaId]);
  // Com todos juntos, o que já foi entregue sai do mapa. A rota inteira aparece ao escolher o motorista.
  const pontos = useMemo(() => paradasDoMapa(motoristaId ? visiveis : visiveis.filter(faltaResolver)), [visiveis, motoristaId]);
  const nomes = useMemo(() => frota.motoristas.map(m => m.nome), [frota]);
  const origens = useMemo(() => Object.fromEntries(frota.rotas.filter(r => !motoristaId || r.motorista_id === motoristaId).map(r => [r.id, (r.configuracao_navegacao ?? {}) as { latitude?: number; longitude?: number; retornar_ao_inicio?: boolean }])), [frota, motoristaId]);
  return (
    <section aria-label="Onde eles estão" className={`${CARTAO} overflow-hidden xl:sticky xl:top-5`}>
      <div className="flex flex-wrap items-center gap-3 px-[22px] py-4">
        <h2 className="mr-auto text-[17px] font-extrabold">Onde eles estão</h2>
        <MapStyleSelector value={estilo} onChange={setEstilo} />
      </div>
      <div className="px-3 pb-3.5 empty:hidden sm:px-[22px]"><MapDriverFilter motoristas={frota.motoristas} selecionado={motoristaId} onSelecionar={onMotorista} /></div>
      <div className="px-3 sm:px-[22px]">
        <RouteMap estiloMapa={estilo} showStartPoint={false} routeOrigins={origens} pontoPartida={partida} paradas={pontos} nomesDaEquipe={nomes} veiculosAtivos={veiculos} otimizado alturaMapa="h-[340px] xl:h-[520px]" />
      </div>
      {escolhido && <DriverStops motorista={escolhido} paradas={visiveis} motivos={motivos} />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-[22px] py-3.5 text-[13px] font-semibold text-[#55657C]">
        {LEGENDA.filter(([, nome]) => escolhido || nome !== 'Entregue').map(([cor, nome]) => <span key={nome} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${cor}`} />{nome}</span>)}
        {!escolhido && <span className="w-full font-medium">Entregou, sai do mapa. Toque no motorista para ver a rota inteira.</span>}
        {!escolhido && veiculos.every(v => v.vistoHa) && <span className="w-full font-medium">Nenhum motorista está online agora.</span>}
        {veiculos.some(v => v.vistoHa) && <span className="w-full font-medium">Veículo cinza: o app parou de enviar a posição. Mostra o último lugar em que foi visto.</span>}
      </div>
    </section>
  );
}
