import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const environment = Deno.env.get('MP_ENVIRONMENT');
/** Database access limited to what this person may do. */
async function signedIn(jwt: string) {
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const userClient = createClient(url, publicKey, { global: { headers: { Authorization: 'Bearer ' + jwt } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: user, error: authError } = await userClient.auth.getUser(jwt);
  if (authError || !user.user || !user.user.email_confirmed_at) throw new Error('Invalid session');
  return userClient;
}
export const billing = {
  accessToken: ['production', 'test'].includes(environment || '') ? Deno.env.get('MERCADOPAGO_ACCESS_TOKEN') || '' : '',
  webhookSecret: Deno.env.get('MERCADOPAGO_WEBHOOK_SECRET') || '',
  publicUrl: 'https://dashboard.entregacondo.com.br',
  allowedOrigins: ['https://entregacondo.com.br'],
  live: environment === 'production',
  fetch,
  reportProviderFailure: (diagnostic: { status: number; reason: string }) => {
    console.error(JSON.stringify({ event: 'mercado_pago_request_rejected', ...diagnostic }));
  },
  reportCheckoutFailure: (diagnostic: { stage: string; providerStartDeltaMs?: number | null }) => {
    console.error(JSON.stringify({ event: 'subscription_checkout_failed', ...diagnostic }));
  },
  lookup: async (jwt: string, company: string) => {
    const userClient = await signedIn(jwt);
    const { data, error } = await userClient.rpc('consultar_checkout_assinatura', { p_empresa_id: company });
    if (error) throw error; return data;
  },
  reserveSwap: async (jwt: string, company: string) => {
    const { data, error } = await (await signedIn(jwt)).rpc('preparar_troca_cartao', { p_empresa_id: company });
    if (error) throw Object.assign(new Error('Swap not reserved'), error.code === '22023' ? { aviso: error.message } : {});
    return data;
  },
  replaced: async (checkout: string) => {
    const { data, error } = await client.rpc('contratos_substituidos', { p_checkout_id: checkout });
    if (error) throw error; return data || [];
  },
  sync: async (params: Record<string, unknown>) => {
    const { data, error } = await client.rpc('sincronizar_assinatura_provedor', { ...params, p_ambiente: environment });
    if (error) throw error; return data === true;
  },
  pix: {
    reserve: async (jwt: string, company: string) => {
      const { data, error } = await (await signedIn(jwt)).rpc('preparar_pix_assinatura', { p_empresa_id: company });
      // Only messages written for the manager (22023) may reach the screen.
      if (error) throw Object.assign(new Error('Pix not reserved'), error.code === '22023' ? { aviso: error.message } : {});
      return data;
    },
    lookup: async (jwt: string, company: string, pix: string) => {
      const { data, error } = await (await signedIn(jwt)).rpc('consultar_pix_assinatura', { p_empresa_id: company, p_pix_id: pix });
      if (error) throw error; return data;
    },
    link: async (params: Record<string, unknown>) => {
      const { data, error } = await client.rpc('vincular_pix_assinatura', params);
      if (error) throw error; return data === true;
    },
    record: async (params: Record<string, unknown>) => {
      const { data, error } = await client.rpc('registrar_pix_assinatura', { ...params, p_ambiente: environment });
      if (error) throw error; return data === true;
    },
    claim: async () => {
      const { data, error } = await client.rpc('reivindicar_pix_para_conferir', { p_ambiente: environment });
      if (error) throw error; return data || [];
    },
  },
  reviewSecret: Deno.env.get('PUSH_WORKER_SECRET') || '',
  claimReviews: async () => {
    const { data, error } = await client.rpc('reivindicar_assinaturas_para_conferir', { p_ambiente: environment });
    if (error) throw error; return data || [];
  },
  reserve: async (jwt: string, company: string) => {
    const userClient = await signedIn(jwt);
    const { data, error } = await userClient.rpc('preparar_checkout_assinatura', { p_empresa_id: company });
    if (error) throw error;
    return data;
  },
  link: async (id: string, preapproval: string, checkoutUrl: string) => {
    const { data, error } = await client.rpc('vincular_checkout_assinatura', { p_checkout_id: id, p_preapproval_id: preapproval, p_url: checkoutUrl });
    if (error) throw error; return data === true;
  },
  context: async (id: string) => {
    const { data, error } = await client.rpc('obter_contexto_pagamento_assinatura', { p_pagamento_id: id });
    if (error) throw error; return data;
  },
  record: async (params: Record<string, unknown>) => {
    const { data, error } = await client.rpc('registrar_pagamento_assinatura', { ...params, p_ambiente: environment });
    if (error) throw error; return data === true;
  },
};
