import { useCallback, useEffect, useState } from 'react';
import type { Feature, MultiLineString } from 'geojson';
import { fetchRoadGeometry, QUOTA_MESSAGE, type RoadCoordinate } from './roadGeometry';

const ESPERA_MS = 800;
const NOVAS_TENTATIVAS_MS = [10_000, 30_000, 90_000];

const desenho = (coordinates: RoadCoordinate[][]): Feature<MultiLineString> => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates } });

/** Linhas pelas ruas de cada rota. Se uma falhar, as outras aparecem e ela é tentada de novo sozinha. */
export function useRoadLines(chave: string, ativo: boolean) {
  const [linhas, setLinhas] = useState<Feature<MultiLineString> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    if (!ativo) return;
    const controle = new AbortController();
    const grupos = JSON.parse(chave) as RoadCoordinate[][];
    let relogio = 0;
    const buscar = async (tentativa: number) => {
      const respostas = await Promise.allSettled(grupos.map(pontos => fetchRoadGeometry(pontos, undefined, controle.signal)));
      if (controle.signal.aborted) return;
      setLinhas(desenho(respostas.flatMap(r => r.status === 'fulfilled' ? r.value : [])));
      const falha = respostas.find(r => r.status === 'rejected');
      if (!falha) return setErro(null);
      const semCota = (falha.reason as Error)?.message === QUOTA_MESSAGE;
      const espera = semCota ? undefined : NOVAS_TENTATIVAS_MS[tentativa];
      setErro(semCota ? 'O desenho do caminho volta amanhã: o limite grátis de hoje acabou. As paradas continuam no mapa.'
        : espera ? 'Não foi possível traçar o caminho agora. Uma nova tentativa será feita automaticamente.' : 'Não foi possível traçar o caminho. As paradas continuam no mapa.');
      if (espera) relogio = window.setTimeout(() => void buscar(tentativa + 1), espera);
    };
    // Espera o mapa parar de mudar antes de pedir o trajeto (economiza cota).
    relogio = window.setTimeout(() => void buscar(0), ESPERA_MS);
    return () => { window.clearTimeout(relogio); controle.abort(); };
  }, [chave, ativo, pedido]);

  return { linhas, erro, tentarAgora: useCallback(() => { setErro(null); setPedido(n => n + 1); }, []) };
}
