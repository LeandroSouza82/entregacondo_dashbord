/** Conferência automática: acha o que um aviso perdido deixou para trás. */
import { merchantReader, reply, type Dependencies } from './mercadoPago.ts';
import { reconcileSubscription } from './subscriptionCharges.ts';
import { checkPix } from './subscriptionPix.ts';

/** Hourly server job. The database decides whose turn it is. */
export function createSubscriptionReview(deps: Dependencies) {
  return async (req: Request) => {
    if (req.method !== 'POST') return reply(405, {});
    if (!deps.accessToken || (deps.reviewSecret || '').length < 32 || !deps.claimReviews) return reply(503, {});
    const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
    const [sent, expected] = await Promise.all([digest(req.headers.get('x-push-worker-secret') || ''), digest(deps.reviewSecret!)]);
    let difference = 0; for (let i = 0; i < sent.length; i++) difference |= sent[i] ^ expected[i];
    if (difference !== 0) return reply(401, {});
    try {
      let conferidas = 0, falhas = 0;
      for (const item of await deps.claimReviews()) {
        try { await reconcileSubscription(deps, item); conferidas++; } catch { falhas++; }
      }
      const merchant = merchantReader(deps);
      for (const item of deps.pix ? await deps.pix.claim() : []) {
        try { await checkPix(deps, item, merchant); conferidas++; } catch { falhas++; }
      }
      return reply(200, { conferidas, falhas });
    } catch { return reply(500, { error: 'Não foi possível conferir as assinaturas.' }); }
  };
}
