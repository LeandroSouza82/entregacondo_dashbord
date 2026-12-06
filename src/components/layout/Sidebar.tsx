import React from 'react';
import {
  LayoutDashboard,
  Route,
  PackageCheck,
  Truck,
  MapPin,
  ShieldCheck,
  FileCheck2,
  BarChart3,
  Settings,
  X,
} from 'lucide-react';
import { EntregaCondoLogo } from '../common/EntregaCondoLogo';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { useVehicleReviewNotifications } from '../../features/vehicles/hooks/useVehicleReviewNotifications';
import { trialProgress, useSubscriptionSummary } from '../../lib/subscriptionSummary';

export type ActiveTab = 'overview' | 'new_route' | 'deliveries' | 'drivers' | 'approvals' | 'condos' | 'history' | 'settings' | 'proofs';

export const TAB_LABELS: Record<ActiveTab, { group: string; label: string }> = {
  overview: { group: 'Operação', label: 'Visão geral' },
  new_route: { group: 'Operação', label: 'Nova rota' },
  deliveries: { group: 'Operação', label: 'Entregas' },
  drivers: { group: 'Operação', label: 'Motoristas' },
  condos: { group: 'Operação', label: 'Endereços' },
  approvals: { group: 'Gestão', label: 'Aprovações' },
  proofs: { group: 'Gestão', label: 'Comprovantes' },
  history: { group: 'Gestão', label: 'Relatórios e histórico' },
  settings: { group: 'Conta', label: 'Configurações' },
};

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  open?: boolean;
  onClose?: () => void;
}

type Item = { id: ActiveTab; icon: React.ComponentType<{ className?: string }>; badge?: string | null; badgeLabel?: string };

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase() || 'EC';
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onTabChange, open = false, onClose }) => {
  const company = useCompanyIdentity();
  const vehicleNotice = useVehicleReviewNotifications(company.id);
  const subscription = useSubscriptionSummary();
  const driverBadge = vehicleNotice.unavailable ? '!' : vehicleNotice.count > 0 ? String(vehicleNotice.count) : null;

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Operação',
      items: [
        { id: 'overview', icon: LayoutDashboard },
        { id: 'new_route', icon: Route },
        { id: 'deliveries', icon: PackageCheck },
        {
          id: 'drivers', icon: Truck, badge: driverBadge,
          badgeLabel: vehicleNotice.unavailable ? 'não foi possível conferir os veículos pendentes' : `${vehicleNotice.count} veículos para analisar`,
        },
        { id: 'condos', icon: MapPin },
      ],
    },
    {
      title: 'Gestão',
      items: [
        { id: 'approvals', icon: ShieldCheck },
        { id: 'proofs', icon: FileCheck2 },
        { id: 'history', icon: BarChart3 },
      ],
    },
  ];

  const go = (tab: ActiveTab) => { onTabChange(tab); onClose?.(); };
  const trial = subscription && !subscription.legado && subscription.estado === 'teste' ? subscription : null;
  const dias = trial?.dias_restantes ?? 0;

  const renderItem = ({ id, icon: Icon, badge, badgeLabel }: Item) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => go(id)}
        aria-current={isActive ? 'page' : undefined}
        aria-label={badge ? `${TAB_LABELS[id].label} · ${badgeLabel}` : undefined}
        className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-semibold transition-colors ${
          isActive ? 'bg-terracotta-600 text-white shadow-sm shadow-black/20' : 'text-[#A9B6CB] hover:bg-[#16243A] hover:text-white'
        }`}
      >
        <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-white' : 'text-[#7D8CA6] group-hover:text-white'}`} />
        <span className="truncate">{TAB_LABELS[id].label}</span>
        {badge && (
          <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${isActive ? 'bg-white/25 text-white' : 'bg-terracotta-600 text-white'}`}>
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {open && <button type="button" aria-label="Fechar menu" onClick={onClose} className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden" />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[256px] flex-shrink-0 select-none flex-col bg-[#0F1B2D] text-slate-200 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 pb-4 pt-5">
          <EntregaCondoLogo height={26} />
          <button type="button" onClick={onClose} aria-label="Fechar menu" className="rounded-lg p-1.5 text-[#A9B6CB] hover:bg-[#16243A] lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-3 flex items-center gap-3 rounded-xl border border-[#22324D] bg-[#16243A] p-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-600 text-xs font-bold text-white">
            {initialsOf(company.name || 'EC')}
          </span>
          <div className="min-w-0">
            <p data-company-identity className="truncate text-[13px] font-bold text-white">{company.name || 'Sua empresa'}</p>
            <p className="truncate text-[11.5px] text-[#A9B6CB]">Painel da empresa</p>
          </div>
        </div>

        <nav aria-label="Menu principal" className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {groups.map(group => (
            <div key={group.title} className="space-y-0.5">
              <p className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#7D8CA6]">{group.title}</p>
              {group.items.map(renderItem)}
            </div>
          ))}
        </nav>

        <div className="space-y-2 px-3 pb-4">
          {trial && (
            <div className="space-y-2.5 rounded-xl border border-[#22324D] bg-[#16243A] p-3.5">
              <p className="text-[12.5px] font-bold text-white">
                Teste grátis · {dias} {dias === 1 ? 'dia restante' : 'dias restantes'}
              </p>
              <div className="h-1.5 rounded-full bg-navy-600" role="progressbar" aria-label="Tempo de teste usado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(trialProgress(dias) * 100)}>
                <div className="h-1.5 rounded-full bg-terracotta-400" style={{ width: `${trialProgress(dias) * 100}%` }} />
              </div>
              <p className="text-[11.5px] leading-snug text-[#A9B6CB]">Assine para manter as operações depois do teste.</p>
              <button
                type="button"
                onClick={() => { document.getElementById('assinatura')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); onClose?.(); }}
                className="w-full rounded-lg bg-white py-2 text-[12.5px] font-bold text-navy-800 hover:bg-slate-100"
              >
                Ver plano e assinar
              </button>
            </div>
          )}
          {renderItem({ id: 'settings', icon: Settings })}
        </div>
      </aside>
    </>
  );
};
