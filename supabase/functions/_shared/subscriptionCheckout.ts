/** Contratação no cartão pelo painel. */
import { mp, panelRequest, reply, resourceId, uuid, type CheckoutDiagnostic, type Dependencies } from './mercadoPago.ts';
import { discardStaleContract, reconcileSubscription } from './subscriptionCharges.ts';

function checkoutUrl(value: unknown) {
  const url = new URL(String(value));
  if (url.protocol !== 'https:' || !['www.mercadopago.com.br', 'mercadopago.com.br'].includes(url.hostname)) throw new Error('Invalid checkout URL');
  return url.href;
}
export function createCheckoutHandler(deps: Dependencies) {
  const returnOrigin = new URL(deps.publicUrl).origin;
  return async (req: Request) => {
    const panel = await panelRequest(deps, req);
    if ('error' in panel) return panel.error;
    const { origin, jwt, body } = panel;
    if (!deps.webhookSecret) return reply(503, { error: 'Pagamento ainda não configurado.' }, origin);
    let stage: CheckoutDiagnostic['stage'] = 'request';
    let providerStartDeltaMs: number | null | undefined;
    try {
      if (body.consultar === true) {
        if (!deps.lookup) throw new Error('Subscription lookup unavailable');
        stage = 'lookup';
        const saved = await deps.lookup(jwt, body.empresa_id);
        if (!saved?.preapproval_id) return reply(200, { estado: 'sem_checkout' }, origin);
        if (saved.ambiente !== (deps.live ? 'production' : 'test')) return reply(503, { error: 'Pagamentos ainda estão em validação.' }, origin);
        stage = 'reconcile';
        const { estado, pagamento } = await reconcileSubscription(deps, { checkout_id: saved.id, preapproval_id: saved.preapproval_id });
        return reply(200, { estado, pagamento }, origin);
      }
      // reserve validates the JWT and approved manager membership on the server.
      stage = 'reserve';
      let checkout = await deps.reserve(jwt, body.empresa_id);
      stage = 'plan';
      if (!uuid.test(checkout.id) || Number(checkout.valor) !== 149.90) throw new Error('Invalid plan');
      if (checkout.ambiente !== (deps.live ? 'production' : 'test')) return reply(503, { error: 'Pagamentos ainda estão em validação. Tente novamente mais tarde.' }, origin);
      if (checkout.url) {
        stage = 'reconcile';
        const context = { checkout_id: checkout.id, preapproval_id: String(checkout.preapproval_id) };
        const { estado, pagamento, inicio } = await reconcileSubscription(deps, context);
        if (estado === 'authorized') return reply(200, { estado, pagamento }, origin);
        if (estado !== 'pending') return reply(409, { error: 'A assinatura foi pausada ou cancelada. Atualize a situação antes de continuar.' }, origin);
        const agora = Date.parse(checkout.servidor_em || '') || Date.now();
        const vencida = Date.parse(inicio || '') < agora - 3_600_000;
        if (!vencida) return reply(200, { url: checkoutUrl(checkout.url) }, origin);
        await discardStaleContract(deps, context);
        // The database replaces a cancelled contract and keeps its history.
        checkout = await deps.reserve(jwt, body.empresa_id);
        if (!uuid.test(checkout.id) || checkout.id === context.checkout_id || Number(checkout.valor) !== 149.90) throw new Error('Contract not renewed');
        if (checkout.url) return reply(200, { url: checkoutUrl(checkout.url) }, origin);
      }
      let scheduledStart: string | undefined;
      let idempotencyKey = checkout.id;
      stage = 'schedule';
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
      stage = 'provider';
      const subscription = await mp(deps, '/preapproval', { method: 'POST',
        headers: { 'X-Idempotency-Key': idempotencyKey }, body: JSON.stringify({
          reason: 'EntregaCondo · Plano mensal', external_reference: checkout.id, payer_email: checkout.email,
          auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 149.90, currency_id: 'BRL', ...(scheduledStart ? { start_date: scheduledStart } : {}) },
          back_url: returnOrigin + '/#/assinatura', status: 'pending',
        }),
      });
      if (typeof subscription.id !== 'string' || !resourceId.test(subscription.id)) throw new Error('Invalid subscription');
      stage = 'schedule';
      if (scheduledStart) {
        const actual = Date.parse(subscription.auto_recurring?.start_date);
        providerStartDeltaMs = Number.isFinite(actual) ? actual - Date.parse(scheduledStart) : null;
        if (providerStartDeltaMs !== 0) throw new Error('Provider did not preserve trial');
      }
      stage = 'url';
      const url = checkoutUrl(subscription.init_point);
      stage = 'link';
      if (!await deps.link(checkout.id, String(subscription.id), url)) throw new Error('Checkout changed');
      return reply(200, { url }, origin);
    } catch {
      try { deps.reportCheckoutFailure?.({ stage, ...(stage === 'schedule' && providerStartDeltaMs !== undefined ? { providerStartDeltaMs } : {}) }); } catch { /* Diagnostics cannot affect billing. */ }
      return reply(400, { error: 'Não foi possível preparar o pagamento. Confira seu acesso e tente novamente.' }, origin);
    }
  };
}
