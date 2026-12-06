import { useEffect, useState } from 'react';
import { requireCompanyId } from './company';
import { supabase } from './supabase';

export type SubscriptionSummary = {
  legado: boolean;
  estado?: string;
  dias_restantes?: number;
  teste_fim?: string;
  servidor_em?: string;
};

/** Resumo da assinatura só para exibir no menu. As regras de acesso ficam no servidor. */
export function useSubscriptionSummary(): SubscriptionSummary | null {
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const id = await requireCompanyId();
        const { data, error } = await supabase.rpc('obter_minha_assinatura', { p_empresa_id: id });
        if (error) throw error;
        const next = data as unknown as SubscriptionSummary;
        if (active && typeof next?.legado === 'boolean') setSummary(next);
      } catch {
        if (active) setSummary(null);
      }
    }
    void load();
    window.addEventListener('focus', load);
    return () => { active = false; window.removeEventListener('focus', load); };
  }, []);
  return summary;
}

/** Fração do teste de 30 dias já usada, entre 0 e 1. */
export function trialProgress(diasRestantes: number | undefined, totalDias = 30): number {
  if (typeof diasRestantes !== 'number' || !Number.isFinite(diasRestantes)) return 0;
  return Math.min(1, Math.max(0, (totalDias - diasRestantes) / totalDias));
}
