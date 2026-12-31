import { LogOut, Plus } from 'lucide-react';
import { EntregaCondoLogo } from '../common/EntregaCondoLogo';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { planAlert, trialProgress, useSubscriptionSummary } from '../../lib/subscriptionSummary';
import { sairDaConta, useUserProfile } from '../../lib/userProfile';
import { COMPANY_NAV, MAIN_NAV, menuTabOf, type ActiveTab, type NavItem } from './navigation';
import { relatosNovos } from '../../features/suporte/relatos';
import { useRelatosNovos } from '../../features/suporte/useRelatosNovos';
import { useDriverBadge } from './useDriverBadge';

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

/** Menu lateral do computador. No celular, quem navega é o MobileNav. */
export function Sidebar({ activeTab, onTabChange }: SidebarProps) {
  const company = useCompanyIdentity();
  const perfil = useUserProfile();
  const driverBadge = useDriverBadge();
  const relatos = useRelatosNovos();
  const subscription = useSubscriptionSummary();
  const trial = subscription && !subscription.legado && subscription.estado === 'teste' ? subscription : null;
  const alerta = planAlert(subscription);
  const dias = trial?.dias_restantes ?? 0;
  const current = menuTabOf(activeTab);

  const renderItem = ({ id, label, icon: Icon }: NavItem) => {
    const active = current === id;
    const badge = id === 'drivers' ? driverBadge : id === 'support' && relatos ? { text: String(relatos), label: relatosNovos(relatos) } : null;
    const aviso = id === 'settings' ? alerta : null;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onTabChange(id)}
        aria-current={active ? 'page' : undefined}
        aria-label={badge ? `${label} · ${badge.label}` : aviso ? `${label} · ${aviso}` : undefined}
        className={`flex min-h-[46px] w-full items-center gap-3 rounded-[10px] px-3 text-[15px] font-semibold transition-colors ${
          active ? 'bg-navy-600 text-white' : 'text-[#A9B6CB] hover:bg-[#16243A] hover:text-white'
        }`}
      >
        <Icon className="h-5 w-5 shrink-0" />
        <span className="truncate">{label}</span>
        {badge && <span className="ml-auto rounded-full bg-terracotta-600 px-2 py-0.5 text-xs font-bold text-white">{badge.text}</span>}
        {aviso && <span aria-hidden="true" className="ml-auto h-2.5 w-2.5 rounded-full bg-[#FACC15]" />}
      </button>
    );
  };

  return (
    <aside className="sticky top-0 flex h-screen w-[248px] flex-shrink-0 select-none flex-col gap-5 overflow-y-auto bg-navy-800 px-3.5 py-5">
      <div className="px-2.5"><EntregaCondoLogo height={26} /></div>

      <button
        type="button"
        onClick={() => onTabChange('new_route')}
        aria-current={activeTab === 'new_route' ? 'page' : undefined}
        className="flex min-h-[50px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-terracotta-600 text-[15px] font-extrabold text-white transition-colors hover:bg-terracotta-700"
      >
        <Plus className="h-5 w-5" />
        Nova rota
      </button>

      <nav aria-label="Menu principal" className="space-y-1">{MAIN_NAV.map(renderItem)}</nav>
      <nav aria-label="Empresa" className="space-y-1 border-t border-[#22324D] pt-4">{COMPANY_NAV.map(renderItem)}</nav>

      <div className="mt-auto space-y-4">
        {trial && (
          <div className="space-y-2.5 rounded-xl bg-[#16243A] p-3.5">
            <p className="text-[13px] font-bold text-white">Teste grátis · {dias} {dias === 1 ? 'dia restante' : 'dias restantes'}</p>
            <div className="h-1.5 rounded-full bg-navy-600" role="progressbar" aria-label="Tempo de teste usado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(trialProgress(dias) * 100)}>
              <div className="h-1.5 rounded-full bg-terracotta-400" style={{ width: `${trialProgress(dias) * 100}%` }} />
            </div>
            <button
              type="button"
              onClick={() => document.getElementById('assinatura')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="w-full rounded-lg bg-white py-2 text-[13px] font-bold text-navy-800 hover:bg-slate-100"
            >
              Ver plano e assinar
            </button>
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-[#22324D] px-1 pt-4">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-600 text-xs font-bold text-white">{perfil.iniciais}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-white">{perfil.nome}</p>
            <p data-company-identity className="truncate text-xs text-[#A9B6CB]">{company.name || 'Sua empresa'}</p>
          </div>
          <button type="button" onClick={() => void sairDaConta()} aria-label="Sair da conta" title="Sair da conta" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#A9B6CB] hover:bg-[#16243A] hover:text-white">
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </aside>
  );
}
