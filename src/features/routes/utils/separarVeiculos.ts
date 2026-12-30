import type { PontoCoordenada } from '../../../types/logistics';

const PERTO_PX = 46;
export const ESPACO_ICONE_PX = 46;
export const ESPACO_ETIQUETA_PX = 24;

export interface Afastamento { lado: number; etiqueta: number }

/** Veículos que ficariam um em cima do outro neste zoom: um ao lado do outro, com os nomes empilhados. */
export function separarVeiculos(veiculos: { id: string; coordenadas: PontoCoordenada }[], zoom: number): Record<string, Afastamento> {
  const resultado: Record<string, Afastamento> = {};
  const livres = [...veiculos].sort((a, b) => a.id.localeCompare(b.id));
  while (livres.length) {
    const primeiro = livres.shift()!, { lat, lng } = primeiro.coordenadas;
    const metrosPorPixel = 78271.5 * Math.cos(lat * Math.PI / 180) / 2 ** zoom;
    const junto = (v: typeof primeiro) => Math.hypot((v.coordenadas.lat - lat) * 111320, (v.coordenadas.lng - lng) * 111320 * Math.cos(lat * Math.PI / 180)) / metrosPorPixel < PERTO_PX;
    const grupo = [primeiro, ...livres.filter(junto)];
    for (const v of grupo.slice(1)) livres.splice(livres.indexOf(v), 1);
    grupo.forEach((v, i) => { resultado[v.id] = { lado: (i - (grupo.length - 1) / 2) * ESPACO_ICONE_PX, etiqueta: i * ESPACO_ETIQUETA_PX }; });
  }
  return resultado;
}
