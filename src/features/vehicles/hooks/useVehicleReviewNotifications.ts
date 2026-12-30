import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

export const vehicleReviewChanged = 'entregacondo:vehicle-review-changed';
export function notifyVehicleReviewChanged() {
  window.dispatchEvent(new Event(vehicleReviewChanged));
}

/** Counts pending vehicles in the authenticated company, including existing drivers. */
export function useVehicleReviewNotifications(companyId: string) {
  const [notice, setNotice] = useState({ companyId: '', count: 0, unavailable: false });
  useEffect(() => {
    let active = true, sequence = 0;
    if (!companyId) return;
    async function refresh() {
      const current = ++sequence;
      try {
        const pending = await supabase.from('veiculos_motoristas').select('user_id')
          .eq('empresa_id', companyId).eq('status_analise', 'pendente');
        if (pending.error) throw pending.error;
        const users = pending.data.map(row => row.user_id);
        // Refused drivers leave the review queue together with their vehicle.
        const refused = users.length ? await supabase.from('solicitacoes_acesso').select('user_id')
          .eq('empresa_id', companyId).eq('status', 'rejeitado').in('user_id', users) : { data: [], error: null };
        if (refused.error) throw refused.error;
        const out = new Set(refused.data.map(row => row.user_id));
        const count = users.filter(user => !out.has(user)).length;
        if (active && current === sequence) setNotice({ companyId, count, unavailable: false });
      } catch {
        if (active && current === sequence) setNotice(previous => ({ companyId, count: previous.companyId === companyId ? previous.count : 0, unavailable: true }));
      }
    }
    void refresh();
    const channel = supabase.channel('vehicle-review-notices:' + companyId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'veiculos_motoristas', filter: 'empresa_id=eq.' + companyId }, () => { void refresh(); })
      .subscribe(status => { if (status === 'SUBSCRIBED') void refresh(); });
    const foreground = () => { if (document.visibilityState !== 'hidden') void refresh(); };
    const timer = window.setInterval(foreground, 30_000);
    window.addEventListener('focus', foreground);
    document.addEventListener('visibilitychange', foreground);
    window.addEventListener(vehicleReviewChanged, foreground);
    return () => {
      active = false; sequence++;
      window.clearInterval(timer);
      window.removeEventListener('focus', foreground);
      document.removeEventListener('visibilitychange', foreground);
      window.removeEventListener(vehicleReviewChanged, foreground);
      void supabase.removeChannel(channel);
    };
  }, [companyId]);
  return notice.companyId === companyId ? notice : { count: 0, unavailable: false };
}
