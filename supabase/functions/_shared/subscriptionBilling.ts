/** Porta única para quem usa mais de uma parte do pagamento (testes). Cada função publicada importa só o seu arquivo. */
export { createCheckoutHandler } from './subscriptionCheckout.ts';
export { createSubscriptionReview } from './subscriptionReview.ts';
export { createSubscriptionWebhook, validWebhookSignature } from './subscriptionWebhook.ts';
export { createManageHandler } from './subscriptionManage.ts';
export { createPixHandler } from './subscriptionPix.ts';
