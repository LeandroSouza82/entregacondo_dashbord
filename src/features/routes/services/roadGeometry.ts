// Cálculo pelas ruas via Edge Function `rotas-viarias` (OpenRouteService gratuito).
// Nada aqui chama API paga: a função no servidor guarda a chave e controla a cota diária.
// Quando a cota acaba ou o serviço falha, estas funções LANÇAM erro — quem chama
// decide o que fazer (a ordenação usa linha reta; métricas "pelas ruas" não são inventadas).
import { podeChamar } from '../../../lib/apiBudget.ts';
export type RoadCoordinate = [number, number];
export interface RoadPlan { lines: RoadCoordinate[][]; kilometers: number; minutes: number }
export interface RoadMatrix { seconds: (number | null)[][]; meters: (number | null)[][] }

type Resposta = {disponivel?: boolean; motivo?: string; linha?: unknown; distancia_m?: unknown; duracao_s?: unknown; duracoes_s?: unknown; distancias_m?: unknown};
export type RoadTransport = (body: {tipo: 'matriz' | 'trajeto'; pontos: RoadCoordinate[]}, signal?: AbortSignal) => Promise<Resposta>;

const defaultTransport: RoadTransport = async (body, signal) => {
  const { supabase } = await import('../../../lib/supabase');
  const { data, error } = await supabase.functions.invoke('rotas-viarias', { body, signal });
  if (error) throw new Error('Cálculo pelas ruas indisponível.');
  return data as Resposta;
};
let transport: RoadTransport = defaultTransport;
/** Só para testes. */
export function setRoadTransport(t: RoadTransport | null) { transport = t ?? defaultTransport; cache.clear(); }

const cache = new Map<string, Promise<unknown>>();
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit) return hit as Promise<T>;
  const p = load();
  cache.set(key, p);
  p.catch(() => cache.delete(key)); // falha/cota não fica presa no cache
  if (cache.size > 300) cache.delete(cache.keys().next().value as string);
  return p;
}

export const QUOTA_MESSAGE = 'Limite diário gratuito do cálculo pelas ruas atingido. Volta amanhã; até lá a ordem usa a distância em linha reta.';
function unavailable(r: Resposta): Error {
  return new Error(r?.motivo === 'cota_diaria' ? QUOTA_MESSAGE : 'Não foi possível calcular o trajeto pelas ruas agora.');
}

/** Só resposta boa fica guardada: uma falha passageira não pode prender o mapa sem caminho. */
async function pedir(tipo: 'matriz' | 'trajeto', pontos: RoadCoordinate[], signal?: AbortSignal): Promise<Resposta> {
  return cached(tipo + JSON.stringify(pontos), async () => {
    const r = podeChamar(tipo) ? await transport({tipo, pontos}, signal) : {disponivel: false, motivo: 'limite_aba'};
    if (!r?.disponivel) throw unavailable(r);
    return r;
  });
}

async function segment(points: RoadCoordinate[], signal?: AbortSignal) {
  const r = await pedir('trajeto', points, signal);
  signal?.throwIfAborted();
  const line = r.linha as RoadCoordinate[];
  const meters = Number(r.distancia_m), seconds = Number(r.duracao_s);
  if (!Array.isArray(line) || line.length < 2 || !Number.isFinite(meters) || !Number.isFinite(seconds) || meters < 0 || seconds < 0)
    throw new Error('Trajeto ou estimativa não encontrado.');
  return {line, meters, seconds};
}

/** O parâmetro `_token` foi mantido por compatibilidade; o Mapbox não é mais chamado. */
export async function fetchRoadPlan(points: RoadCoordinate[], _token?: string, signal?: AbortSignal): Promise<RoadPlan> {
  if (points.length < 2) throw new Error('Estimativa viária indisponível.');
  const lines: RoadCoordinate[][] = [];
  let meters = 0, seconds = 0;
  for (let start = 0; start < points.length - 1; start += 49) {
    const s = await segment(points.slice(start, start + 50), signal);
    lines.push(s.line); meters += s.meters; seconds += s.seconds;
  }
  return {lines, kilometers: meters / 1000, minutes: seconds / 60};
}
export async function fetchRoadGeometry(points: RoadCoordinate[], _token?: string, signal?: AbortSignal): Promise<RoadCoordinate[][]> {
  return points.length < 2 ? [] : (await fetchRoadPlan(points, _token, signal)).lines;
}

/** Matriz completa de tempos (s) e distâncias (m) pelas ruas, até 100 pontos. */
export async function fetchRoadMatrix(points: RoadCoordinate[], signal?: AbortSignal): Promise<RoadMatrix> {
  if (points.length < 2 || points.length > 100) throw new Error('Cálculo viário aceita de 2 a 100 pontos.');
  const r = await pedir('matriz', points, signal);
  signal?.throwIfAborted();
  const ok = (m: unknown) => Array.isArray(m) && m.length === points.length && m.every(l => Array.isArray(l) && l.length === points.length);
  if (!ok(r.duracoes_s) || !ok(r.distancias_m)) throw new Error('Resposta viária incompleta.');
  return {seconds: r.duracoes_s as (number | null)[][], meters: r.distancias_m as (number | null)[][]};
}
