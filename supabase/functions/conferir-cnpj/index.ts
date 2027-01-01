import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { criarHandler, type Reserva } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const opcoes = {auth: {persistSession: false, autoRefreshToken: false}};
const servidor = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, opcoes);

Deno.serve(criarHandler({
  origens: ['https://dashboard.entregacondo.com.br', 'https://entregacondo.com.br', 'https://www.entregacondo.com.br',
    'https://entregacondo-dashboard-git-fe-ea0194-leandros-projects-8cb07f1f.vercel.app'],
  fetch,
  reservar: async (jwt, cnpj) => {
    const usuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {...opcoes, global: {headers: {Authorization: `Bearer ${jwt}`}}});
    const sessao = await usuario.auth.getUser(jwt);
    if (sessao.error || !sessao.data.user) return null;
    const {data, error} = await usuario.rpc('reservar_consulta_cnpj', {p_documento: cnpj});
    if (error) throw new Error('reserva');
    return data as Reserva;
  },
  gravar: async (cnpj, situacao, razao) => {
    const {error} = await servidor.rpc('gravar_consulta_cnpj', {p_documento: cnpj, p_situacao: situacao, p_razao_social: razao});
    if (error) throw new Error('gravacao');
  },
}));
