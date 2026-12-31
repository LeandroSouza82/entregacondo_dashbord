/** Um mês do plano pago por Pix: gera o QR Code e confere o pagamento. */
import { merchantReader, mp, panelRequest, planChargeStatus, reply, uuid, type Dependencies, type PixCharge } from './mercadoPago.ts';

const INDISPONIVEL = 'O Pix não está disponível agora. Tente de novo em instantes ou assine com cartão.';

/** Reads the charge at Mercado Pago and records it. Nothing sent by the browser can approve a payment. */
export async function checkPix(deps: Dependencies, charge: PixCharge, merchant: () => Promise<string>): Promise<string> {
  if (!deps.pix || !/^\d{1,30}$/.test(charge.pagamento_id)) throw new Error('Pix unavailable');
  const payment = await mp(deps, '/v1/payments/' + charge.pagamento_id);
  if (String(payment.id) !== charge.pagamento_id || payment.external_reference !== charge.pix_id || payment.payment_method_id !== 'pix') throw new Error('Wrong payment');
  const status = planChargeStatus(deps, payment, await merchant());
  if (!await deps.pix.record({ p_id: charge.pix_id, p_pagamento_id: charge.pagamento_id, p_status: status,
    p_valor: Number(payment.transaction_amount), p_moeda: payment.currency_id,
    p_aprovado_em: payment.date_approved || null, p_atualizado_em: payment.date_last_updated })) throw new Error('Pix not recorded');
  return status;
}

export function createPixHandler(deps: Dependencies) {
  const merchant = merchantReader(deps);
  return async (req: Request) => {
    const panel = await panelRequest(deps, req);
    if ('error' in panel) return panel.error;
    const { origin, jwt, body } = panel, ambiente = deps.live ? 'production' : 'test';
    if (!deps.pix) return reply(503, { error: INDISPONIVEL }, origin);
    try {
      if (body.acao === 'conferir') {
        if (!uuid.test(body.pix_id)) return reply(400, { error: 'Pix inválido.' }, origin);
        const saved = await deps.pix.lookup(jwt, body.empresa_id, body.pix_id);
        if (!saved || saved.ambiente !== ambiente) return reply(404, { error: 'Pix não encontrado.' }, origin);
        return reply(200, { status: await checkPix(deps, { pix_id: saved.id, pagamento_id: saved.pagamento_id }, merchant) }, origin);
      }
      if (body.acao !== 'criar') return reply(400, { error: 'Pedido inválido.' }, origin);
      // Second round only when the open code turned out to be expired or cancelled.
      for (let round = 0; round < 2; round++) {
        const pix = await deps.pix.reserve(jwt, body.empresa_id);
        if (!uuid.test(pix.id) || Number(pix.valor) !== 149.90) throw new Error('Invalid plan');
        if (pix.ambiente !== ambiente) return reply(503, { error: INDISPONIVEL }, origin);
        if (pix.pagamento_id) {
          const status = await checkPix(deps, { pix_id: pix.id, pagamento_id: pix.pagamento_id }, merchant);
          if (status === 'pending') return reply(200, { pix_id: pix.id, status, qr: pix.qr, qr_imagem: pix.qr_imagem, expira_em: pix.expira_em }, origin);
          if (status === 'approved' || status === 'in_process') return reply(200, { pix_id: pix.id, status }, origin);
          continue;
        }
        const payment = await mp(deps, '/v1/payments', { method: 'POST', headers: { 'X-Idempotency-Key': pix.id }, body: JSON.stringify({
          transaction_amount: 149.90, description: 'EntregaCondo · 1 mês do plano', payment_method_id: 'pix', external_reference: pix.id, payer: { email: pix.email },
        }) });
        const data = payment.point_of_interaction?.transaction_data, qr = data?.qr_code, imagem = data?.qr_code_base64;
        if (!/^\d{1,30}$/.test(String(payment.id)) || payment.external_reference !== pix.id || payment.status !== 'pending'
          || typeof qr !== 'string' || !qr.startsWith('0002') || typeof imagem !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(imagem)) throw new Error('Invalid Pix');
        const expira = Date.parse(payment.date_of_expiration), expira_em = new Date(Number.isFinite(expira) ? expira : Date.now() + 86_400_000).toISOString();
        if (!await deps.pix.link({ p_id: pix.id, p_pagamento_id: String(payment.id), p_qr: qr, p_qr_imagem: imagem, p_expira_em: expira_em })) throw new Error('Pix not linked');
        return reply(200, { pix_id: pix.id, status: 'pending', qr, qr_imagem: imagem, expira_em }, origin);
      }
      throw new Error('Pix not created');
    } catch (failure) {
      const aviso = (failure as { aviso?: unknown }).aviso;
      return typeof aviso === 'string' ? reply(409, { error: aviso }, origin) : reply(502, { error: INDISPONIVEL }, origin);
    }
  };
}
