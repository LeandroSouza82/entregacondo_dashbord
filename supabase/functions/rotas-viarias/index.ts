import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { criarHandler } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const servidor = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false, autoRefreshToken: false}});
const publica = Deno.env.get('SUPABASE_ANON_KEY')!;

Deno.serve(criarHandler({
  orsKey: Deno.env.get('ORS_API_KEY') || '',
  // Lista separada por vírgula, ex.: https://entregacondo.com.br,http://localhost:5173
  origens: (Deno.env.get('PAINEL_ORIGENS') || 'https://entregacondo.com.br,https://www.entregacondo.com.br,https://dashboard.entregacondo.com.br,https://entregacondo-dashboard.vercel.app').split(',').map(s => s.trim()).filter(Boolean),
  fetch,
  membroAprovado: async (jwt) => {
    const usuario = createClient(url, publica, {global: {headers: {Authorization: 'Bearer ' + jwt}}, auth: {persistSession: false, autoRefreshToken: false}});
    const {data: user, error} = await usuario.auth.getUser(jwt);
    if (error || !user.user) throw new Error('sessao');
    // RLS: cada usuário enxerga as próprias linhas de empresa_membros.
    const {data, error: e2} = await usuario.from('empresa_membros').select('id')
      .eq('user_id', user.user.id).eq('status', 'aprovado').in('papel', ['admin', 'gestor', 'motorista']).limit(1);
    if (e2) throw e2;
    return (data?.length ?? 0) > 0;
  },
  reservarCota: async (servico) => {
    const {data, error} = await servidor.rpc('reservar_cota_rotas', {p_servico: servico});
    if (error) throw error;
    return data === true;
  },
}));
