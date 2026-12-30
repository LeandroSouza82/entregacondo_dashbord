import { BarChart3, Building2, House, PackageCheck, Settings, Truck } from 'lucide-react';
import type { ComponentType } from 'react';

export type ActiveTab = 'overview' | 'new_route' | 'deliveries' | 'drivers' | 'approvals' | 'condos' | 'history' | 'settings' | 'proofs';

export interface NavItem {
  id: ActiveTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

/** Telas do dia a dia. "Nova rota" é o botão de destaque e fica fora da lista. */
export const MAIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Início', icon: House },
  { id: 'deliveries', label: 'Entregas', icon: PackageCheck },
  { id: 'condos', label: 'Clientes', icon: Building2 },
  { id: 'drivers', label: 'Motoristas', icon: Truck },
];

export const COMPANY_NAV: NavItem[] = [
  { id: 'history', label: 'Relatórios', icon: BarChart3 },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

/** Telas que ficam dentro de outra: aparecem como abas no topo da tela principal. */
export const SECTION_TABS: { id: ActiveTab; label: string }[][] = [
  [{ id: 'deliveries', label: 'Entregas' }, { id: 'proofs', label: 'Comprovantes' }],
  [{ id: 'drivers', label: 'Equipe' }, { id: 'approvals', label: 'Aprovações' }],
];

export function sectionTabsOf(tab: ActiveTab) {
  return SECTION_TABS.find(section => section.some(item => item.id === tab)) ?? null;
}

/** Item do menu que deve ficar marcado para a tela aberta. */
export function menuTabOf(tab: ActiveTab): ActiveTab {
  return sectionTabsOf(tab)?.[0].id ?? tab;
}
