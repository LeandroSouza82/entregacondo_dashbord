import { useEffect, useState } from 'react';
import { requireCompanyId } from './company';
import { supabase } from './supabase';
import { ASSINATURA_MUDOU, avisoPix, type Assinatura } from '../features/assinatura/assinatura';

export type SubscriptionSummary = Pick<Assinatura, 'legado'> & Partial<Assinatura>;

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
    window.addEventListener(ASSINATURA_MUDOU, load);
    return () => { active = false; window.removeEventListener('focus', load); window.removeEventListener(ASSINATURA_MUDOU, load); };
  }, []);
  return summary;
}

/** Texto do sinal em Configurações quando o plano pago por Pix pede atenção. */
export const planAlert = (summary: SubscriptionSummary | null): string | null => avisoPix(summary)?.texto ?? null;

/** Fração do teste de 30 dias já usada, entre 0 e 1. */
export function trialProgress(diasRestantes: number | undefined, totalDias = 30): number {
  if (typeof diasRestantes !== 'number' || !Number.isFinite(diasRestantes)) return 0;
  return Math.min(1, Math.max(0, (totalDias - diasRestantes) / totalDias));
}
