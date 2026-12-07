// Cálculo pelas ruas usando o OpenRouteService (plano gratuito, sem cartão).
// - Só membros aprovados (gestão ou motorista) podem chamar.
// - Cada chamada reserva 1 unidade da cota diária no banco ANTES de ir ao ORS.
// - Cota esgotada, ORS fora do ar ou chave ausente => {disponivel:false} e o
//   painel usa a estimativa em linha reta. Nunca há cobrança.
export type Ponto = [number, number]; // [longitude, latitude]
export type Servico = 'matriz' | 'trajeto';
export interface Dependencias {
  orsKey: string;
  membroAprovado: (jwt: string) => Promise<boolean>;
  reservarCota: (servico: Servico) => Promise<boolean>;
  fetch: typeof fetch;
  origens: string[];
}
// api.openrouteservice.org foi descontinuado em favor de api.heigit.org/openrouteservice
const ORS = 'https://api.heigit.org/openrouteservice';
const MAX_TRAJETO = 50;  // ORS: até 50 pontos por trajeto
const MAX_MATRIZ = 101;  // motorista + 100 paradas; ORS: origens x destinos <= 3500 por chamada

function resposta(status: number, corpo: object, origem: string) {
  return new Response(JSON.stringify(corpo), {status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origem, 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }});
}

export function pontosValidos(valor: unknown, max = MAX_MATRIZ): Ponto[] | null {
  if (!Array.isArray(valor) || valor.length < 2 || valor.length > max) return null;
  const pontos: Ponto[] = [];
  for (const p of valor) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const [lng, lat] = p.map(Number);
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
    pontos.push([lng, lat]);
  }
  return pontos;
}

async function chamarOrs(deps: Dependencias, caminho: string, corpo: object) {
  const r = await deps.fetch(ORS + caminho, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {Authorization: deps.orsKey, 'Content-Type': 'application/json', Accept: 'application/json, application/geo+json'},
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error('ORS_' + r.status);
  return await r.json();
}

function numeros(m: unknown, linhas: number, n: number): (number | null)[][] | null {
  if (!Array.isArray(m) || m.length !== linhas) return null;
  return m.every(l => Array.isArray(l) && l.length === n)
    ? (m as unknown[][]).map(l => l.map(v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null))
    : null;
}

export function criarHandler(deps: Dependencias) {
  return async (req: Request): Promise<Response> => {
    const pedida = req.headers.get('origin');
    if (pedida && !deps.origens.includes(pedida)) {
      console.warn('Origem recusada:', pedida.slice(0, 100));
      return resposta(403, {erro: 'Origem não permitida.'}, deps.origens[0]);
    }
    const o = pedida || deps.origens[0];
    if (req.method === 'OPTIONS') return resposta(200, {}, o);
    if (req.method !== 'POST') return resposta(405, {erro: 'Método não permitido.'}, o);
    const jwt = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!jwt) return resposta(401, {erro: 'Entre na sua conta.'}, o);
    let corpo: {tipo?: unknown; pontos?: unknown};
    try {
      const texto = await req.text();
      if (texto.length > 20000) return resposta(413, {erro: 'Pedido grande demais.'}, o);
      corpo = JSON.parse(texto);
    } catch { return resposta(400, {erro: 'Pedido inválido.'}, o); }
    const tipo = corpo?.tipo;
    const pontos = pontosValidos(corpo?.pontos, tipo === 'trajeto' ? MAX_TRAJETO : MAX_MATRIZ);
    if ((tipo !== 'matriz' && tipo !== 'trajeto') || !pontos) return resposta(400, {erro: 'Pedido inválido.'}, o);
    try { if (!await deps.membroAprovado(jwt)) return resposta(403, {erro: 'Acesso restrito a membros aprovados.'}, o); }
    catch { return resposta(401, {erro: 'Sessão inválida.'}, o); }
    if (!deps.orsKey) return resposta(200, {disponivel: false, motivo: 'nao_configurado'}, o);
    // Cada chamada ao ORS reserva 1 unidade ANTES de sair; sem reserva, não chama.
    const reservar = async () => { try { return await deps.reservarCota(tipo); } catch { return false; } };
    try {
      if (tipo === 'matriz') {
        const n = pontos.length, porChamada = Math.max(1, Math.floor(3500 / n));
        const duracoes: (number | null)[][] = [], distancias: (number | null)[][] = [];
        for (let inicio = 0; inicio < n; inicio += porChamada) {
          if (!await reservar()) return resposta(200, {disponivel: false, motivo: 'cota_diaria'}, o);
          const origens = Array.from({length: Math.min(porChamada, n - inicio)}, (_, i) => inicio + i);
          const d = await chamarOrs(deps, '/v2/matrix/driving-car', {locations: pontos, sources: origens, metrics: ['duration', 'distance'], units: 'm'});
          const du = numeros(d?.durations, origens.length, n), di = numeros(d?.distances, origens.length, n);
          if (!du || !di) throw new Error('ORS_FORMATO');
          duracoes.push(...du); distancias.push(...di);
        }
        return resposta(200, {disponivel: true, duracoes_s: duracoes, distancias_m: distancias}, o);
      }
      if (!await reservar()) return resposta(200, {disponivel: false, motivo: 'cota_diaria'}, o);
      const d = await chamarOrs(deps, '/v2/directions/driving-car/geojson', {coordinates: pontos, instructions: false});
      const f = d?.features?.[0];
      const linha = f?.geometry?.coordinates, s = f?.properties?.summary;
      if (!Array.isArray(linha) || linha.length < 2) throw new Error('ORS_FORMATO');
      const metros = Number(s?.distance ?? 0), segundos = Number(s?.duration ?? 0);
      if (!Number.isFinite(metros) || !Number.isFinite(segundos) || metros < 0 || segundos < 0) throw new Error('ORS_FORMATO');
      return resposta(200, {disponivel: true, linha, distancia_m: metros, duracao_s: segundos}, o);
    } catch {
      return resposta(200, {disponivel: false, motivo: 'servico'}, o);
    }
  };
}
