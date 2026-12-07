// Busca de endereço (Google Places API New) pelo servidor.
// A chave fica só no Supabase (secret GOOGLE_PLACES_KEY); o navegador nunca a vê.
// - Só usuários logados.
// - Pedido fixo: Brasil, pt-BR, raio de 50 km da Grande Florianópolis; campos mínimos.
// - As cotas diárias do Google (300 sugestões / 150 detalhes) bloqueiam antes de cobrar.
// - Sem chave, cota esgotada ou erro => {disponivel:false} e o painel usa o buscador gratuito.
export interface Dependencias {
  googleKey: string;
  referer: string; // a chave tem restrição de site: o pedido se identifica como o painel
  usuarioLogado: (jwt: string) => Promise<boolean>;
  fetch: typeof fetch;
  origens: string[];
}
const GOOGLE = 'https://places.googleapis.com/v1';
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
const SESSAO = /^[A-Za-z0-9-]{8,64}$/;

function resposta(status: number, corpo: object, origem: string) {
  return new Response(JSON.stringify(corpo), {status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origem, 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }});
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
    let corpo: {tipo?: unknown; texto?: unknown; placeId?: unknown; sessao?: unknown};
    try {
      const t = await req.text();
      if (t.length > 2000) return resposta(413, {erro: 'Pedido grande demais.'}, o);
      corpo = JSON.parse(t);
    } catch { return resposta(400, {erro: 'Pedido inválido.'}, o); }
    const sessao = typeof corpo.sessao === 'string' && SESSAO.test(corpo.sessao) ? corpo.sessao : undefined;
    const tipo = corpo.tipo;
    const texto = typeof corpo.texto === 'string' ? corpo.texto.trim() : '';
    const placeId = typeof corpo.placeId === 'string' ? corpo.placeId : '';
    if (!(tipo === 'sugestoes' && texto.length >= 2 && texto.length <= 200) && !(tipo === 'detalhes' && PLACE_ID.test(placeId)))
      return resposta(400, {erro: 'Pedido inválido.'}, o);
    try { if (!await deps.usuarioLogado(jwt)) return resposta(401, {erro: 'Sessão inválida.'}, o); }
    catch { return resposta(401, {erro: 'Sessão inválida.'}, o); }
    if (!deps.googleKey) return resposta(200, {disponivel: false, motivo: 'nao_configurado'}, o);
    const headers = {'X-Goog-Api-Key': deps.googleKey, 'Referer': deps.referer, 'Content-Type': 'application/json'};
    try {
      if (tipo === 'sugestoes') {
        const r = await deps.fetch(GOOGLE + '/places:autocomplete', {method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(8000),
          body: JSON.stringify({input: texto, includedRegionCodes: ['br'], languageCode: 'pt-BR', ...(sessao ? {sessionToken: sessao} : {}),
            locationRestriction: {circle: {center: {latitude: -27.5954, longitude: -48.548}, radius: 50000.0}}})});
        if (r.status === 429) return resposta(200, {disponivel: false, motivo: 'cota_diaria'}, o);
        if (!r.ok) return resposta(200, {disponivel: false, motivo: 'servico'}, o);
        const d = await r.json();
        const sugestoes = (Array.isArray(d?.suggestions) ? d.suggestions : []).map((s: {placePrediction?: Record<string, any>}) => s.placePrediction).filter(Boolean)
          .slice(0, 10).map((p: Record<string, any>) => ({placeId: String(p.placeId || ''),
            mainText: String(p.structuredFormat?.mainText?.text || p.text?.text || ''),
            secondaryText: String(p.structuredFormat?.secondaryText?.text || ''), fullText: String(p.text?.text || '')}))
          .filter((p: {placeId: string}) => PLACE_ID.test(p.placeId));
        return resposta(200, {disponivel: true, sugestoes}, o);
      }
      const q = new URLSearchParams({fields: 'id,displayName,formattedAddress,location', ...(sessao ? {sessionToken: sessao} : {})});
      const r = await deps.fetch(`${GOOGLE}/places/${encodeURIComponent(placeId)}?${q}`, {headers, redirect: 'error', signal: AbortSignal.timeout(8000)});
      if (r.status === 429) return resposta(200, {disponivel: false, motivo: 'cota_diaria'}, o);
      if (!r.ok) return resposta(200, {disponivel: false, motivo: 'servico'}, o);
      const d = await r.json();
      const lat = Number(d?.location?.latitude), lng = Number(d?.location?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return resposta(200, {disponivel: false, motivo: 'servico'}, o);
      return resposta(200, {disponivel: true, lugar: {lat, lng, nome: String(d?.displayName?.text || ''), endereco: String(d?.formattedAddress || '')}}, o);
    } catch {
      return resposta(200, {disponivel: false, motivo: 'servico'}, o);
    }
  };
}
