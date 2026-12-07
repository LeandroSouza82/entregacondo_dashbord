import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { criarHandler } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const publica = Deno.env.get('SUPABASE_ANON_KEY')!;

Deno.serve(criarHandler({
  googleKey: Deno.env.get('GOOGLE_PLACES_KEY') || '',
  referer: 'https://entregacondo.com.br/',
  origens: (Deno.env.get('PAINEL_ORIGENS') || 'https://entregacondo.com.br,https://www.entregacondo.com.br,https://dashboard.entregacondo.com.br,https://entregacondo-dashboard.vercel.app').split(',').map(s => s.trim()).filter(Boolean),
  fetch,
  usuarioLogado: async (jwt) => {
    const usuario = createClient(url, publica, {auth: {persistSession: false, autoRefreshToken: false}});
    const {data, error} = await usuario.auth.getUser(jwt);
    return !error && Boolean(data.user);
  },
}));
