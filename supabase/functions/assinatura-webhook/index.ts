import { createSubscriptionWebhook } from '../_shared/subscriptionWebhook.ts';
import { billing } from '../_shared/subscriptionBillingAdapter.ts';
Deno.serve(createSubscriptionWebhook(billing));
