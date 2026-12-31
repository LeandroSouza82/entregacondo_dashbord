import { createPixHandler } from '../_shared/subscriptionPix.ts';
import { billing } from '../_shared/subscriptionBillingAdapter.ts';
Deno.serve(createPixHandler(billing));
