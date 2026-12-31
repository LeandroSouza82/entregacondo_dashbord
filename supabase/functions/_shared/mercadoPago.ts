/** Conversa com o Mercado Pago e respostas HTTP: a base usada por cartão, Pix, avisos e conferência. */
export type Checkout = { id: string; email: string; url?: string; preapproval_id?: string; valor: number; ambiente: 'test' | 'production'; inicio_cobranca?: string | null; servidor_em?: string; estado_provedor?: string; renovar?: boolean };
export type PaymentContext = { checkout_id: string; preapproval_id: string };
type BillingDiagnostic = {
  status: number;
  reason: 'test_account_mismatch' | 'invalid_credentials' | 'invalid_return_url' | 'invalid_payer' | 'provider_rejected' | 'provider_unavailable' | 'network_unavailable';
};
export type CheckoutDiagnostic = {
  stage: 'request' | 'lookup' | 'reconcile' | 'reserve' | 'plan' | 'provider' | 'schedule' | 'url' | 'link';
  providerStartDeltaMs?: number | null;
};
export type PixCharge = { pix_id: string; pagamento_id: string };
type PixDependencies = {
  reserve: (jwt: string, company: string) => Promise<{ id: string; pagamento_id?: string | null; qr?: string | null; qr_imagem?: string | null; expira_em?: string | null; email: string; valor: number; ambiente: string }>;
  lookup: (jwt: string, company: string, pix: string) => Promise<{ id: string; pagamento_id: string; ambiente: string } | null>;
  link: (params: Record<string, unknown>) => Promise<boolean>;
  record: (params: Record<string, unknown>) => Promise<boolean>;
  claim: () => Promise<PixCharge[]>;
};
export type Dependencies = {
  accessToken: string; webhookSecret: string; publicUrl: string; allowedOrigins?: string[]; live: boolean;
  reserve: (jwt: string, company: string) => Promise<Checkout>;
  link: (id: string, preapproval: string, url: string) => Promise<boolean>;
  context: (payment: string) => Promise<PaymentContext | { pix_id: string } | null>;
  record: (params: Record<string, unknown>) => Promise<boolean>;
  lookup?: (jwt: string, company: string) => Promise<{id: string; preapproval_id?: string; ambiente: string; troca?: {id: string; preapproval_id: string} | null} | null>;
  /** New card: contract that replaces the current one only after it is authorized. */
  reserveSwap?: (jwt: string, company: string) => Promise<Checkout>;
  /** Older contracts of the same company still open after a new card was authorized. */
  replaced?: (checkout: string) => Promise<PaymentContext[]>;
  sync?: (params: Record<string, unknown>) => Promise<boolean>;
  reviewSecret?: string;
  claimReviews?: () => Promise<PaymentContext[]>;
  pix?: PixDependencies;
  fetch: typeof fetch;
  reportProviderFailure?: (diagnostic: BillingDiagnostic) => void;
  reportCheckoutFailure?: (diagnostic: CheckoutDiagnostic) => void;
};
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const resourceId = /^[a-zA-Z0-9_-]{1,100}$/;
export function reply(status: number, body: object, origin?: string) {
  return new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    ...(origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } : {}),
  } });
}
export async function jsonBody(req: Request | Response) {
  const reader = req.body?.getReader(); let bytes = 0; const chunks: Uint8Array[] = [];
  if (!reader) throw new Error('Empty body');
  while (true) { const { value, done } = await reader.read(); if (done) break; bytes += value.length; if (bytes > 32768) { await reader.cancel(); throw new Error('Body too large'); } chunks.push(value); }
  const body = new Uint8Array(bytes); let offset = 0; for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(body));
}
function reportProviderFailure(deps: Dependencies, diagnostic: BillingDiagnostic) {
  // Only fixed categories and HTTP status may leave this helper. Never log
  // provider bodies, request payloads, emails, session JWTs or server secrets.
  try { deps.reportProviderFailure?.(diagnostic); } catch { /* Diagnostics cannot affect billing. */ }
}
function providerFailure(status: number, message: unknown): BillingDiagnostic {
  const text = typeof message === 'string' ? message.toLowerCase() : '';
  const reason = status === 401 || status === 403 ? 'invalid_credentials'
    : text.includes('both payer and collector') && text.includes('test') ? 'test_account_mismatch'
    : text.includes('back_url') ? 'invalid_return_url'
    : text.includes('payer_email') ? 'invalid_payer'
    : status >= 500 ? 'provider_unavailable' : 'provider_rejected';
  return { status, reason };
}
export async function mp(deps: Dependencies, path: string, init?: RequestInit) {
  if (!deps.accessToken) throw new Error('Billing not configured');
  let response: Response;
  try {
    response = await deps.fetch('https://api.mercadopago.com' + path, { ...init,
      headers: { Authorization: 'Bearer ' + deps.accessToken, 'Content-Type': 'application/json', ...init?.headers },
      signal: AbortSignal.timeout(6000), redirect: 'error',
    });
  } catch {
    reportProviderFailure(deps, { status: 0, reason: 'network_unavailable' });
    throw new Error('Payment provider unavailable');
  }
  if (!response.ok) {
    let message: unknown;
    try { message = (await jsonBody(response))?.message; } catch { /* Malformed or oversized response. */ }
    reportProviderFailure(deps, providerFailure(response.status, message));
    throw new Error('Payment provider unavailable');
  }
  return await response.json();
}

/** Id of the receiving account, remembered for a few minutes. */
export function merchantReader(deps: Dependencies) {
  let merchant: { id: string; until: number } | null = null;
  return async () => {
    if (merchant && merchant.until > Date.now()) return merchant.id;
    const account = await mp(deps, '/users/me');
    if (!/^\d+$/.test(String(account.id))) throw new Error('Invalid merchant');
    merchant = { id: String(account.id), until: Date.now() + 300_000 }; return merchant.id;
  };
}

/** Any charge of this plan: right account, environment, value and currency. Returns the status to record. */
export function planChargeStatus(deps: Dependencies, payment: any, merchant: string): string {
  if (String(payment.collector_id) !== merchant || payment.live_mode !== deps.live
    || Number(payment.transaction_amount) !== 149.90
    || payment.currency_id !== 'BRL' || !Number.isFinite(Date.parse(payment.date_last_updated))) throw new Error('Invalid payment');
  return Number(payment.transaction_amount_refunded || 0) > 0 ? 'refunded' : payment.status;
}

/** Requests from the panel: allowed origin, signed-in person and a valid company. */
export async function panelRequest(deps: Dependencies, req: Request): Promise<{ error: Response } | { origin: string; jwt: string; body: any }> {
  const own = new URL(deps.publicUrl).origin, sent = req.headers.get('origin');
  if (sent && ![own, ...(deps.allowedOrigins || [])].includes(sent)) return { error: reply(403, { error: 'Origem não permitida.' }) };
  const origin = sent || own;
  if (req.method === 'OPTIONS') return { error: reply(200, {}, origin) };
  if (req.method !== 'POST') return { error: reply(405, { error: 'Método não permitido.' }, origin) };
  const jwt = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!jwt) return { error: reply(401, { error: 'Entre na sua conta.' }, origin) };
  if (!deps.accessToken) return { error: reply(503, { error: 'Pagamento ainda não configurado.' }, origin) };
  let body: any = null; try { body = await jsonBody(req); } catch { /* Handled below. */ }
  if (!uuid.test(body?.empresa_id)) return { error: reply(400, { error: 'Empresa inválida.' }, origin) };
  return { origin, jwt, body };
}
