/** Assinatura no cartão, depois de contratada: cancelar e trocar o cartão. */
import { panelRequest, reply, type Dependencies } from './mercadoPago.ts';
import { closeContract, syncSubscription } from './subscriptionCharges.ts';
import { openContract } from './subscriptionCheckout.ts';

const FALHA = { cancelar: 'Não foi possível cancelar agora. Nenhuma alteração foi confirmada. Tente novamente em instantes.', trocar: 'Não foi possível iniciar a troca do cartão. O cartão atual continua cadastrado. Tente novamente em instantes.' };

export function createManageHandler(deps: Dependencies) {
  return async (req: Request) => {
    const panel = await panelRequest(deps, req);
    if ('error' in panel) return panel.error;
    const { origin, jwt, body } = panel, acao = body.acao as keyof typeof FALHA;
    if (acao !== 'cancelar' && acao !== 'trocar') return reply(400, { error: 'Pedido inválido.' }, origin);
    try {
      if (acao === 'trocar') {
        if (!deps.reserveSwap || !deps.replaced || !deps.webhookSecret) throw new Error('Swap unavailable');
        const { status, body: answer } = await openContract(deps, () => deps.reserveSwap!(jwt, body.empresa_id), () => {});
        return reply(status, answer, origin);
      }
      // The lookup validates the JWT and approved manager membership on the server.
      const saved = await deps.lookup!(jwt, body.empresa_id);
      if (!saved?.preapproval_id) return reply(409, { error: 'Não há assinatura no cartão para cancelar.' }, origin);
      if (saved.ambiente !== (deps.live ? 'production' : 'test')) return reply(503, { error: FALHA.cancelar }, origin);
      const context = { checkout_id: saved.id, preapproval_id: saved.preapproval_id };
      const { estado } = await syncSubscription(deps, context.preapproval_id, context.checkout_id);
      if (estado === 'pending') return reply(409, { error: 'Não há assinatura no cartão para cancelar.' }, origin);
      // An unfinished card change must not restart the subscription later.
      if (saved.troca) await closeContract(deps, { checkout_id: saved.troca.id, preapproval_id: saved.troca.preapproval_id });
      await closeContract(deps, context);
      return reply(200, { estado: 'cancelled' }, origin);
    } catch (failure) {
      const aviso = (failure as { aviso?: unknown }).aviso;
      return typeof aviso === 'string' ? reply(409, { error: aviso }, origin) : reply(502, { error: FALHA[acao] }, origin);
    }
  };
}
