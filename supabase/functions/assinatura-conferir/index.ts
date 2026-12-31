import { createSubscriptionReview } from '../_shared/subscriptionReview.ts';
import { billing } from '../_shared/subscriptionBillingAdapter.ts';
Deno.serve(createSubscriptionReview(billing));
