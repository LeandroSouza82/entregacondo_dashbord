// Confere na consulta pública (BrasilAPI, dados da Receita Federal) se o CNPJ existe e está ativo.
// - Só usuários logados, com limite diário controlado pelo banco.
// - O resultado fica gravado no servidor: o navegador não consegue informar um resultado falso.
// - Consulta fora do ar => situacao 'indisponivel': o cadastro segue e o suporte recebe um alerta.
export type Situacao = 'ativa' | 'inativa' | 'nao_encontrada';
export interface Reserva { consultar: boolean; documento?: string; situacao?: Situacao; razao_social?: string | null }
export interface Dependencias {
  origens: string[];
  fetch: typeof fetch;
  /** null: sessão inválida. */
  reservar: (jwt: string, cnpj: string) => Promise<Reserva | null>;
  gravar: (cnpj: string, situacao: Situacao, razaoSocial: string | null) => Promise<void>;
}
const CONSULTA = 'https://brasilapi.com.br/api/cnpj/v1/';
const ATIVA = 2;

function resposta(status: number, corpo: object, origem: string) {
  return new Response(JSON.stringify(corpo), {status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origem, 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }});
}

/** null: não foi possível concluir nada sobre o CNPJ. */
async function consultar(buscar: typeof fetch, cnpj: string): Promise<{situacao: Situacao; razao: string | null} | null> {
  const r = await buscar(CONSULTA + cnpj, {headers: {'Accept': 'application/json', 'User-Agent': 'EntregaCondo (suporte@entregacondo.com.br)'}, redirect: 'error', signal: AbortSignal.timeout(8000)});
  // O formato novo, com letras, pode ainda não constar na consulta: a ausência não prova nada.
  if (r.status === 404 && /^\d{14}$/.test(cnpj)) return {situacao: 'nao_encontrada', razao: null};
  if (!r.ok) return null;
  const d = await r.json();
  if (String(d?.cnpj ?? '').toUpperCase() !== cnpj || !Number.isInteger(d?.situacao_cadastral)) return null;
  const razao = typeof d.razao_social === 'string' ? d.razao_social.trim().slice(0, 120) : '';
  return {situacao: d.situacao_cadastral === ATIVA ? 'ativa' : 'inativa', razao: razao || null};
}

export function criarHandler(deps: Dependencias) {
  return async (req: Request): Promise<Response> => {
    const pedida = req.headers.get('origin');
    if (pedida && !deps.origens.includes(pedida)) return resposta(403, {erro: 'Origem não permitida.'}, deps.origens[0]);
    const o = pedida || deps.origens[0];
    if (req.method === 'OPTIONS') return resposta(200, {}, o);
    if (req.method !== 'POST') return resposta(405, {erro: 'Método não permitido.'}, o);
    const jwt = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!jwt) return resposta(401, {erro: 'Entre na sua conta.'}, o);
    let cnpj = '';
    try {
      const t = await req.text();
      if (t.length > 200) return resposta(413, {erro: 'Pedido grande demais.'}, o);
      cnpj = String(JSON.parse(t)?.cnpj ?? '').toUpperCase();
    } catch { return resposta(400, {erro: 'Pedido inválido.'}, o); }
    if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) return resposta(400, {erro: 'CNPJ inválido.'}, o);
    try {
      const reserva = await deps.reservar(jwt, cnpj);
      if (!reserva) return resposta(401, {erro: 'Sessão inválida.'}, o);
      if (reserva.situacao) return resposta(200, {situacao: reserva.situacao, razao_social: reserva.razao_social ?? null}, o);
      if (!reserva.consultar) return resposta(200, {situacao: 'indisponivel'}, o);
      const achado = await consultar(deps.fetch, cnpj);
      if (!achado) return resposta(200, {situacao: 'indisponivel'}, o);
      await deps.gravar(cnpj, achado.situacao, achado.razao);
      return resposta(200, {situacao: achado.situacao, razao_social: achado.razao}, o);
    } catch (e) {
      console.error('Consulta de CNPJ indisponível:', e instanceof Error ? e.name : 'erro');
      return resposta(200, {situacao: 'indisponivel'}, o);
    }
  };
}
