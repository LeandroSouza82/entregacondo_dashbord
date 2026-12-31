/** Assinatura no cartão: situação do contrato e mensalidades. */
import { mp, planChargeStatus, resourceId, uuid, type Dependencies, type PaymentContext } from './mercadoPago.ts';

export async function syncSubscription(deps: Dependencies, id: string, expectedCheckout?: string) {
  if (!resourceId.test(id) || !deps.sync) throw new Error('Subscription reconciliation unavailable');
  const subscription = await mp(deps, '/preapproval/' + id);
  const merchant = await mp(deps, '/users/me');
  if (subscription.id !== id || !uuid.test(subscription.external_reference)
    || (expectedCheckout && subscription.external_reference !== expectedCheckout)
    || !/^\d+$/.test(String(merchant.id)) || String(subscription.collector_id) !== String(merchant.id)
    || Number(subscription.auto_recurring?.transaction_amount) !== 149.90
    || subscription.auto_recurring?.currency_id !== 'BRL' || subscription.auto_recurring?.frequency !== 1
    || subscription.auto_recurring?.frequency_type !== 'months'
    || !['pending', 'authorized', 'paused', 'cancelled'].includes(subscription.status)
    || !Number.isFinite(Date.parse(subscription.last_modified))) throw new Error('Invalid subscription');
  if (!await deps.sync({p_checkout_id: subscription.external_reference, p_preapproval_id: id,
    p_status: subscription.status, p_atualizado_em: subscription.last_modified,
    p_inicio_cobranca: subscription.auto_recurring?.start_date || null,
    p_proxima_cobranca: subscription.next_payment_date || null})) throw new Error('Subscription not recorded');
  if (subscription.status === 'authorized' && deps.replaced) {
    // Never two contracts charging the same company. A failure here makes the notice or the review try again.
    for (const old of await deps.replaced(subscription.external_reference)) await closeContract(deps, old);
  }
  return { estado: subscription.status as string, merchant: String(merchant.id), inicio: subscription.auto_recurring?.start_date as string | undefined };
}

/** An abandoned contract whose first charge date is already past cannot be reused: it is cancelled so a new one gets the right date. */
export async function discardStaleContract(deps: Dependencies, context: PaymentContext) {
  await mp(deps, '/preapproval/' + context.preapproval_id, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) });
  const { estado } = await syncSubscription(deps, context.preapproval_id, context.checkout_id);
  if (estado !== 'cancelled') throw new Error('Stale contract still open');
}

/** Ends a contract at Mercado Pago, even if it was already cancelled there. */
export async function closeContract(deps: Dependencies, context: PaymentContext) {
  const { estado } = await syncSubscription(deps, context.preapproval_id, context.checkout_id);
  if (estado !== 'cancelled') await discardStaleContract(deps, context);
}

/** Single gate for every charge: only a payment of this plan, received by this account, is recorded. */
export async function recordCharge(deps: Dependencies, context: PaymentContext, payment: any, merchant: string) {
  const status = planChargeStatus(deps, payment, merchant);
  const ok = await deps.record({ p_checkout_id: context.checkout_id, p_preapproval_id: context.preapproval_id,
    p_pagamento_id: String(payment.id), p_status: status, p_valor: Number(payment.transaction_amount), p_moeda: payment.currency_id,
    p_aprovado_em: payment.date_approved || null, p_atualizado_em: payment.date_last_updated });
  if (!ok) throw new Error('Payment not recorded');
  return status;
}

/** Asks Mercado Pago for the state of the subscription and its latest charges, so a lost notification never blocks who paid. */
export async function reconcileSubscription(deps: Dependencies, context: PaymentContext) {
  const { estado, merchant, inicio } = await syncSubscription(deps, context.preapproval_id, context.checkout_id);
  if (estado === 'pending') return { estado, pagamento: null, inicio };
  const found = await mp(deps, `/authorized_payments/search?preapproval_id=${context.preapproval_id}&limit=50`);
  if (!Array.isArray(found?.results)) throw new Error('Invalid invoices');
  // Oldest first: each month extends the previous one.
  const invoices = found.results.filter((i: any) => String(i?.preapproval_id) === context.preapproval_id && /^\d{1,30}$/.test(String(i?.payment?.id)))
    .sort((a: any, b: any) => Date.parse(a.debit_date || a.date_created) - Date.parse(b.debit_date || b.date_created)).slice(-6);
  let pagamento: string | null = null; let failed = false;
  for (const invoice of invoices) {
    try {
      const id = String(invoice.payment.id), payment = await mp(deps, '/v1/payments/' + id);
      if (String(payment.id) !== id) throw new Error('Wrong payment');
      pagamento = await recordCharge(deps, context, payment, merchant);
    } catch { failed = true; } // One odd charge cannot hide the others.
  }
  if (failed) throw new Error('Charge not reconciled');
  return { estado, pagamento, inicio };
}
