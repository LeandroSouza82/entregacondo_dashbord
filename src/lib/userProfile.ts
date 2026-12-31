import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface UserProfile {
  nome: string;
  primeiroNome: string;
  email: string;
  iniciais: string;
}

const VAZIO: UserProfile = { nome: 'Gestor', primeiroNome: 'Gestor', email: '', iniciais: 'G' };

export function extrairPerfil(user: User | null | undefined): UserProfile {
  if (!user) return VAZIO;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const nome = String(meta.nome_gestor || meta.name || meta.full_name || user.email?.split('@')[0] || 'Gestor').trim() || 'Gestor';
  const partes = nome.split(/\s+/).filter(Boolean);
  const iniciais = partes.length >= 2
    ? `${partes[0][0]}${partes[partes.length - 1][0]}`
    : nome.slice(0, 2);
  return { nome, primeiroNome: partes[0] || nome, email: user.email || '', iniciais: iniciais.toUpperCase() };
}

/** O nome digitado no cadastro vale mais que o da conta Google, que se repete a cada entrada. */
export async function guardarNomeGestor(nome: string): Promise<void> {
  try { await supabase.auth.updateUser({ data: { nome_gestor: nome } }); } catch { /* Só exibição: o cadastro já foi concluído. */ }
}

/** Nome e iniciais do usuário logado, só para exibição. */
export function useUserProfile(): UserProfile {
  const [perfil, setPerfil] = useState<UserProfile>(VAZIO);
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => { if (active && data?.user) setPerfil(extrairPerfil(data.user)); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setPerfil(extrairPerfil(session?.user));
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  return perfil;
}

export async function sairDaConta() {
  localStorage.removeItem('ec_demo_auth');
  localStorage.removeItem('ec_active_company_id');
  await supabase.auth.signOut({ scope: 'local' });
  if (window.location.search.includes('demo=')) {
    const url = new URL(window.location.href);
    url.searchParams.delete('demo');
    window.location.href = url.pathname + url.search;
  } else {
    window.location.reload();
  }
}
