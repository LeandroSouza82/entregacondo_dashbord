import { createSubscriptionReview } from '../_shared/subscriptionBilling.ts';
import { billing } from '../_shared/subscriptionBillingAdapter.ts';
Deno.serve(createSubscriptionReview(billing));
