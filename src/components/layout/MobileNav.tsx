import { useEffect, useRef, useState } from 'react';
import { LogOut, Menu, Plus } from 'lucide-react';
import { EntregaCondoLogo } from '../common/EntregaCondoLogo';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { planAlert, useSubscriptionSummary } from '../../lib/subscriptionSummary';
import { sairDaConta } from '../../lib/userProfile';
import { COMPANY_NAV, MAIN_NAV, menuTabOf, type ActiveTab, type NavItem } from './navigation';
import { relatosNovos } from '../../features/suporte/relatos';
import { useRelatosNovos } from '../../features/suporte/useRelatosNovos';
import { useDriverBadge } from './useDriverBadge';

/** Barra fixa do topo no celular. */
export function MobileTopBar() {
  const company = useCompanyIdentity();
  return (
    <div className="fixed inset-x-0 top-0 z-40 flex h-[52px] items-center justify-between gap-4 bg-navy-800 px-4">
      <EntregaCondoLogo height={22} />
      <span className="truncate text-[13px] font-semibold text-[#A9B6CB]">{company.name || 'Sua empresa'}</span>
    </div>
  );
}

const DIRECT = MAIN_NAV.filter(item => item.id !== 'drivers');
const MORE = [...MAIN_NAV.filter(item => item.id === 'drivers'), ...COMPANY_NAV];

/** Menu fixo embaixo no celular, com "Nova rota" no centro e o resto em "Mais". */
export function MobileNav({ activeTab, onTabChange }: { activeTab: ActiveTab; onTabChange: (tab: ActiveTab) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const badge = useDriverBadge();
  const relatos = useRelatosNovos();
  const alerta = planAlert(useSubscriptionSummary());
  const avisos = [badge?.label, relatos ? relatosNovos(relatos) : null, alerta].filter(Boolean).join(' · ');
  const current = menuTabOf(activeTab);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  const go = (tab: ActiveTab) => { setOpen(false); onTabChange(tab); };
  const slot = (active: boolean) => `flex min-h-[60px] min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs ${active ? 'font-extrabold text-terracotta-600' : 'font-semibold text-[#55657C]'}`;
  const direct = ({ id, label, icon: Icon }: NavItem) => (
    <button key={id} type="button" onClick={() => go(id)} aria-current={current === id ? 'page' : undefined} className={slot(current === id)}>
      <Icon className="h-6 w-6" />{label}
    </button>
  );

  return (
    <nav ref={ref} aria-label="Menu do celular" className="fixed inset-x-0 bottom-0 z-40 flex items-center border-t border-[#D3DBE6] bg-white px-1.5 pb-[max(8px,env(safe-area-inset-bottom))] pt-1">
      {DIRECT.slice(0, 2).map(direct)}
      <button type="button" onClick={() => go('new_route')} aria-current={activeTab === 'new_route' ? 'page' : undefined} className="flex min-h-[60px] flex-[1.15] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-2xl bg-terracotta-600 text-xs font-extrabold text-white">
        <Plus className="h-[26px] w-[26px]" />Nova rota
      </button>
      {DIRECT.slice(2).map(direct)}
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={avisos ? `Mais · ${avisos}` : undefined} className={`relative ${slot(MORE.some(item => item.id === current))}`}>
        <Menu className="h-6 w-6" />Mais
        {(badge || relatos || alerta) && <span aria-hidden="true" className={`absolute right-[calc(50%-20px)] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${badge || relatos ? 'bg-terracotta-600' : 'bg-[#EAB308]'}`} />}
      </button>

      {open && (
        <div className="absolute bottom-[calc(100%+10px)] right-2 w-60 rounded-2xl border border-[#D3DBE6] bg-white py-2 shadow-floating">
          {MORE.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => go(id)} className="flex min-h-[54px] w-full items-center gap-3.5 px-[18px] text-base font-bold text-navy-800">
              <Icon className="h-[22px] w-[22px]" />{label}
              {id === 'drivers' && badge && <span className="ml-auto rounded-full bg-terracotta-600 px-2 py-0.5 text-xs text-white">{badge.text}</span>}
              {id === 'support' && Boolean(relatos) && <span className="ml-auto rounded-full bg-terracotta-600 px-2 py-0.5 text-xs text-white">{relatos}</span>}
              {id === 'settings' && alerta && <span aria-hidden="true" className="ml-auto h-3 w-3 rounded-full bg-[#EAB308]" />}
            </button>
          ))}
          <button type="button" onClick={() => void sairDaConta()} className="flex min-h-[54px] w-full items-center gap-3.5 border-t border-[#EEF1F5] px-[18px] text-base font-bold text-red-800">
            <LogOut className="h-[22px] w-[22px]" />Sair da conta
          </button>
        </div>
      )}
    </nav>
  );
}
