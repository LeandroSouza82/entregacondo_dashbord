/** Contratação no cartão pelo painel. */
import { mp, panelRequest, reply, resourceId, uuid, type Checkout, type CheckoutDiagnostic, type Dependencies } from './mercadoPago.ts';
import { discardStaleContract, reconcileSubscription, syncSubscription } from './subscriptionCharges.ts';

function checkoutUrl(value: unknown) {
  const url = new URL(String(value));
  if (url.protocol !== 'https:' || !['www.mercadopago.com.br', 'mercadopago.com.br'].includes(url.hostname)) throw new Error('Invalid checkout URL');
  return url.href;
}
/** Opens (or reuses) the contract at Mercado Pago. `reserve` validates the JWT and approved manager membership on the server. */
export async function openContract(deps: Dependencies, reserve: () => Promise<Checkout>, note: (stage: CheckoutDiagnostic['stage'], delta?: number | null) => void): Promise<{ status: number; body: object }> {
  note('reserve');
  let checkout = await reserve();
  note('plan');
  if (!uuid.test(checkout.id) || Number(checkout.valor) !== 149.90) throw new Error('Invalid plan');
  if (checkout.ambiente !== (deps.live ? 'production' : 'test')) return { status: 503, body: { error: 'Pagamentos ainda estão em validação. Tente novamente mais tarde.' } };
  if (checkout.url) {
    note('reconcile');
    const context = { checkout_id: checkout.id, preapproval_id: String(checkout.preapproval_id) };
    const { estado, pagamento, inicio } = await reconcileSubscription(deps, context);
    if (estado === 'authorized') return { status: 200, body: { estado, pagamento } };
    if (estado !== 'pending') return { status: 409, body: { error: 'A assinatura foi pausada ou cancelada. Atualize a situação antes de continuar.' } };
    const agora = Date.parse(checkout.servidor_em || '') || Date.now();
    const vencida = Date.parse(inicio || '') < agora - 3_600_000;
    // `renovar`: something was paid meanwhile, so the first charge must move to the end of it.
    if (!vencida && !checkout.renovar) return { status: 200, body: { url: checkoutUrl(checkout.url) } };
    await discardStaleContract(deps, context);
    // The database replaces a cancelled contract and keeps its history.
    checkout = await reserve();
    if (!uuid.test(checkout.id) || checkout.id === context.checkout_id || Number(checkout.valor) !== 149.90) throw new Error('Contract not renewed');
    if (checkout.url) return { status: 200, body: { url: checkoutUrl(checkout.url) } };
  }
  let scheduledStart: string | undefined;
  let idempotencyKey = checkout.id;
  note('schedule');
  if (checkout.inicio_cobranca) {
    const start = Date.parse(checkout.inicio_cobranca), serverNow = Date.parse(checkout.servidor_em || '');
    if (!Number.isFinite(start) || !Number.isFinite(serverNow)) throw new Error('Invalid billing schedule');
    if (start > serverNow) {
      // Mercado Pago returns whole seconds. Round upward so its response
      // cannot schedule a charge before the original trial ends.
      const wholeSecondStart = Math.ceil(start / 1000) * 1000;
      scheduledStart = new Date(wholeSecondStart).toISOString();
      // A previous fractional request may already be cached by the provider.
      // Keep retries stable without reusing that rejected schedule.
      if (wholeSecondStart !== start) idempotencyKey += '-' + wholeSecondStart;
    }
  }
  note('provider');
  const subscription = await mp(deps, '/preapproval', { method: 'POST',
    headers: { 'X-Idempotency-Key': idempotencyKey }, body: JSON.stringify({
      reason: 'EntregaCondo · Plano mensal', external_reference: checkout.id, payer_email: checkout.email,
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 149.90, currency_id: 'BRL', ...(scheduledStart ? { start_date: scheduledStart } : {}) },
      back_url: new URL(deps.publicUrl).origin + '/#/assinatura', status: 'pending',
    }),
  });
  if (typeof subscription.id !== 'string' || !resourceId.test(subscription.id)) throw new Error('Invalid subscription');
  note('schedule');
  if (scheduledStart) {
    const actual = Date.parse(subscription.auto_recurring?.start_date);
    const delta = Number.isFinite(actual) ? actual - Date.parse(scheduledStart) : null;
    note('schedule', delta);
    if (delta !== 0) throw new Error('Provider did not preserve trial');
  }
  note('url');
  const url = checkoutUrl(subscription.init_point);
  note('link');
  if (!await deps.link(checkout.id, String(subscription.id), url)) throw new Error('Checkout changed');
  return { status: 200, body: { url } };
}

export function createCheckoutHandler(deps: Dependencies) {
  return async (req: Request) => {
    const panel = await panelRequest(deps, req);
    if ('error' in panel) return panel.error;
    const { origin, jwt, body } = panel;
    if (!deps.webhookSecret) return reply(503, { error: 'Pagamento ainda não configurado.' }, origin);
    const progress: CheckoutDiagnostic = { stage: 'request' };
    try {
      if (body.consultar === true) {
        if (!deps.lookup) throw new Error('Subscription lookup unavailable');
        progress.stage = 'lookup';
        const saved = await deps.lookup(jwt, body.empresa_id);
        if (!saved?.preapproval_id) return reply(200, { estado: 'sem_checkout' }, origin);
        if (saved.ambiente !== (deps.live ? 'production' : 'test')) return reply(503, { error: 'Pagamentos ainda estão em validação.' }, origin);
        progress.stage = 'reconcile';
        let context = { checkout_id: saved.id, preapproval_id: saved.preapproval_id };
        if (saved.troca && (await syncSubscription(deps, saved.troca.preapproval_id, saved.troca.id)).estado === 'authorized') context = { checkout_id: saved.troca.id, preapproval_id: saved.troca.preapproval_id };
        const { estado, pagamento } = await reconcileSubscription(deps, context);
        return reply(200, { estado, pagamento }, origin);
      }
      const { status, body: answer } = await openContract(deps, () => deps.reserve(jwt, body.empresa_id), (stage, delta) => { progress.stage = stage; if (delta !== undefined) progress.providerStartDeltaMs = delta; });
      return reply(status, answer, origin);
    } catch {
      try { deps.reportCheckoutFailure?.(progress.stage === 'schedule' ? progress : { stage: progress.stage }); } catch { /* Diagnostics cannot affect billing. */ }
      return reply(400, { error: 'Não foi possível preparar o pagamento. Confira seu acesso e tente novamente.' }, origin);
    }
  };
}
