/** Avisos que o Mercado Pago envia. */
import { jsonBody, merchantReader, mp, reply, resourceId, uuid, type Dependencies, type PaymentContext } from './mercadoPago.ts';
import { recordCharge, syncSubscription } from './subscriptionCharges.ts';
import { checkPix } from './subscriptionPix.ts';

export async function validWebhookSignature(req: Request, id: string, secret: string) {
  if (!secret || !resourceId.test(id)) return false;
  const requestId = req.headers.get('x-request-id') || '';
  if (!/^[a-zA-Z0-9_-]{1,200}$/.test(requestId)) return false;
  const parts = (req.headers.get('x-signature') || '').split(',').map(v => v.trim().split('='));
  if (parts.filter(p => p[0] === 'ts').length !== 1 || parts.filter(p => p[0] === 'v1').length !== 1) return false;
  const ts = parts.find(p => p[0] === 'ts')?.[1] || '', signature = parts.find(p => p[0] === 'v1')?.[1] || '';
  if (!/^\d{10,13}$/.test(ts) || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`id:${id.toLowerCase()};request-id:${requestId};ts:${ts};`)));
  let difference = 0; for (let i = 0; i < signed.length; i++) difference |= signed[i] ^ parseInt(signature.slice(i * 2, i * 2 + 2), 16);
  // Old deliveries are safe: resource state is fetched again and the DB records
  // payment ids idempotently. Rejecting old timestamps would break MP retries.
  return difference === 0;
}

export function createSubscriptionWebhook(deps: Dependencies) {
  const merchantId = merchantReader(deps);
  return async (req: Request) => {
    if (req.method !== 'POST') return reply(405, {});
    if (!deps.webhookSecret || !deps.accessToken) return reply(503, {});
    try {
      const url = new URL(req.url); const id = url.searchParams.get('data.id') || '';
      if (!await validWebhookSignature(req, id, deps.webhookSecret)) return reply(401, {});
      const body = await jsonBody(req); const type = body?.type;
      if (String(body?.data?.id).toLowerCase() !== id.toLowerCase() || (url.searchParams.has('type') && url.searchParams.get('type') !== type)) return reply(400, {});
      if (type === 'subscription_preapproval') {
        await syncSubscription(deps, id);
        return reply(200, { received: true });
      }
      if (!['subscription_authorized_payment', 'payment'].includes(type)) return reply(200, { received: true });
      if (!/^\d{1,30}$/.test(id)) return reply(400, {});
      let context: PaymentContext; let payment;
      if (type === 'subscription_authorized_payment') {
        const invoice = await mp(deps, '/authorized_payments/' + id);
        if (String(invoice.id) !== id || !resourceId.test(String(invoice.preapproval_id)) || Number(invoice.transaction_amount) !== 149.90 || invoice.currency_id !== 'BRL') throw new Error('Invalid invoice');
        if (!invoice.payment?.id) return reply(200, { received: true });
        const subscription = await mp(deps, '/preapproval/' + invoice.preapproval_id);
        if (String(subscription.id) !== String(invoice.preapproval_id) || !uuid.test(String(subscription.external_reference))
          || String(subscription.collector_id) !== await merchantId()
          || Number(subscription.auto_recurring?.transaction_amount) !== 149.90 || subscription.auto_recurring?.currency_id !== 'BRL'
          || subscription.auto_recurring?.frequency !== 1 || subscription.auto_recurring?.frequency_type !== 'months') throw new Error('Invalid subscription');
        if (invoice.external_reference && String(invoice.external_reference) !== String(subscription.external_reference)) throw new Error('Wrong invoice reference');
        context = { checkout_id: String(subscription.external_reference), preapproval_id: String(subscription.id) };
        if (!/^\d{1,30}$/.test(String(invoice.payment.id))) throw new Error('Invalid payment id');
        payment = await mp(deps, '/v1/payments/' + invoice.payment.id);
        if (String(payment.id) !== String(invoice.payment.id)) throw new Error('Wrong payment');
      } else {
        // A standalone payment cannot grant access. This path only reconciles
        // previously registered subscription charges (refunds/chargebacks).
        const saved = await deps.context(id);
        if (!saved) return reply(200, { received: true });
        if ('pix_id' in saved) { await checkPix(deps, { pix_id: saved.pix_id, pagamento_id: id }, merchantId); return reply(200, { received: true }); }
        context = saved; payment = await mp(deps, '/v1/payments/' + id);
        if (String(payment.id) !== id) throw new Error('Wrong payment');
      }
      await recordCharge(deps, context, payment, await merchantId());
      return reply(200, { received: true });
    } catch { return reply(500, { error: 'Não foi possível conferir a notificação.' }); }
  };
}
