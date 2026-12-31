import { createManageHandler } from '../_shared/subscriptionManage.ts';
import { billing } from '../_shared/subscriptionBillingAdapter.ts';
Deno.serve(createManageHandler(billing));
