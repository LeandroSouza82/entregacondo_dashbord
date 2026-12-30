import { useMemo, useState } from 'react';
import type { Frota } from '../../../features/inicio/carregarInicio';
import { veiculosNoMapa } from '../../../features/inicio/resumoInicio';
import { obterPontoPartidaPadrao } from '../../../features/routes/services/routeOptimization';
import type { PontoParada } from '../../../types/logistics';
import { MapStyleSelector } from '../../routing/MapStyleSelector';
import { RouteMap } from '../../routing/RouteMap';
import { DEFAULT_MAP_STYLE } from '../../routing/mapStyles';
import { CARTAO } from '../../routing/nova-rota/estilos';

const LEGENDA = [['bg-blue-700', 'A caminho'], ['bg-green-700', 'Entregue'], ['bg-red-600', 'Com problema']];

export function LiveMap({ frota, paradas, motoristaId }: { frota: Frota; paradas: PontoParada[]; motoristaId: string }) {
  const [estilo, setEstilo] = useState(DEFAULT_MAP_STYLE);
  const [partida] = useState(obterPontoPartidaPadrao);
  const veiculos = useMemo(() => veiculosNoMapa(frota).filter(v => !motoristaId || v.id === motoristaId), [frota, motoristaId]);
  const visiveis = useMemo(() => {
    const rotas = new Set(frota.rotas.filter(r => r.motorista_id === motoristaId).map(r => r.id));
    return motoristaId ? paradas.filter(p => p.rotaId && rotas.has(p.rotaId)) : paradas;
  }, [frota, paradas, motoristaId]);
  const origens = useMemo(() => Object.fromEntries(frota.rotas.map(r => [r.id, (r.configuracao_navegacao ?? {}) as { latitude?: number; longitude?: number; retornar_ao_inicio?: boolean }])), [frota]);
  return (
    <section aria-label="Onde eles estão" className={`${CARTAO} overflow-hidden xl:sticky xl:top-5`}>
      <div className="flex flex-wrap items-center gap-3 px-[22px] py-4">
        <h2 className="mr-auto text-[17px] font-extrabold">Onde eles estão</h2>
        <MapStyleSelector value={estilo} onChange={setEstilo} />
      </div>
      <div className="px-3 sm:px-[22px]">
        <RouteMap estiloMapa={estilo} showStartPoint={false} routeOrigins={origens} pontoPartida={partida} paradas={visiveis} veiculosAtivos={veiculos} otimizado alturaMapa="h-[340px] xl:h-[520px]" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-[22px] py-3.5 text-[13px] font-semibold text-[#55657C]">
        {LEGENDA.map(([cor, nome]) => <span key={nome} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${cor}`} />{nome}</span>)}
        {veiculos.every(v => v.vistoHa) && <span className="w-full font-medium">Nenhum motorista está online agora.</span>}
        {veiculos.some(v => v.vistoHa) && <span className="w-full font-medium">Veículo apagado: sem sinal. Mostra o último lugar em que foi visto.</span>}
      </div>
    </section>
  );
}
