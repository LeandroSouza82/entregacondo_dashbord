// Google Places pelo servidor (Edge Function `enderecos`): a chave nunca vem para o navegador.
// Devolve null quando o Google não está disponível (sem chave, cota do dia, erro);
// quem chama usa o buscador gratuito de reserva.
export interface SugestaoGoogle { placeId: string; mainText: string; secondaryText: string; fullText: string }
export interface LugarGoogle { lat: number; lng: number; nome: string; endereco: string }

type Corpo = { tipo: 'sugestoes'; texto: string; sessao?: string } | { tipo: 'detalhes'; placeId: string; sessao?: string };
type Resposta = { disponivel?: boolean; sugestoes?: SugestaoGoogle[]; lugar?: LugarGoogle };

import { podeChamar } from './apiBudget';

async function chamar(corpo: Corpo, signal?: AbortSignal): Promise<Resposta | null> {
  if (!podeChamar('enderecos')) return null; // disjuntor: segue no buscador gratuito
  try {
    const { supabase } = await import('./supabase');
    const { data: sessao } = await supabase.auth.getSession();
    if (!sessao.session) return null; // demo / sem login: só o buscador gratuito
    const { data, error } = await supabase.functions.invoke('enderecos', { body: corpo, signal });
    if (error || !data?.disponivel) return null;
    return data as Resposta;
  } catch {
    return null;
  }
}

export async function googleSugestoes(texto: string, sessao?: string, signal?: AbortSignal): Promise<SugestaoGoogle[] | null> {
  const r = await chamar({ tipo: 'sugestoes', texto, sessao }, signal);
  return Array.isArray(r?.sugestoes) ? r!.sugestoes : null;
}

export async function googleDetalhes(placeId: string, sessao?: string, signal?: AbortSignal): Promise<LugarGoogle | null> {
  const r = await chamar({ tipo: 'detalhes', placeId, sessao }, signal);
  const l = r?.lugar;
  return l && Number.isFinite(l.lat) && Number.isFinite(l.lng) ? l : null;
}
