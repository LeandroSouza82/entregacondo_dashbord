import { createCheckoutHandler } from '../_shared/subscriptionCheckout.ts';
import { billing } from '../_shared/subscriptionBillingAdapter.ts';
Deno.serve(createCheckoutHandler(billing));
