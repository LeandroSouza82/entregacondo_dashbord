import { fetchRoadMatrix, type RoadCoordinate } from "./roadGeometry.ts";
// Tempos de deslocamento pelas ruas (segundos) entre todos os pontos, para inserir
// coletas e montar horários. Uma única chamada à matriz gratuita (até 100 pontos).
// `old`, `added`, `end` e `token` ficam na assinatura por compatibilidade.
export async function collectionRoadCosts(
  points: RoadCoordinate[],
  _old: number[],
  _added: number[],
  _end: number | undefined,
  _token: string,
  signal?: AbortSignal,
): Promise<number[][]> {
  if (points.length < 2)
    throw new Error("Cálculo viário indisponível para inserir coletas.");
  let seconds: (number | null)[][];
  try {
    seconds = (await fetchRoadMatrix(points, signal)).seconds;
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    const motivo = (error as Error)?.message?.startsWith("Limite diário") ? ` ${(error as Error).message}` : "";
    throw new Error(`Não foi possível comparar os trajetos das coletas. Tente novamente.${motivo}`);
  }
  return points.map((_, i) =>
    points.map((__, j) => {
      if (i === j) return 0;
      const v = seconds[i]?.[j];
      return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : Infinity;
    }),
  );
}
