import { BarChart3, Building2, FileCheck2, House, LifeBuoy, PackageCheck, Settings, Truck } from 'lucide-react';
import type { ComponentType } from 'react';

export type ActiveTab = 'overview' | 'new_route' | 'deliveries' | 'drivers' | 'condos' | 'history' | 'settings' | 'support' | 'proofs';

export interface NavItem {
  id: ActiveTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

/** Telas do dia a dia. "Nova rota" é o botão de destaque e fica fora da lista. */
export const MAIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Início', icon: House },
  { id: 'deliveries', label: 'Entregas', icon: PackageCheck },
  { id: 'proofs', label: 'Comprovantes', icon: FileCheck2 },
  { id: 'condos', label: 'Clientes', icon: Building2 },
  { id: 'drivers', label: 'Motoristas', icon: Truck },
];

export const COMPANY_NAV: NavItem[] = [
  { id: 'history', label: 'Relatórios', icon: BarChart3 },
  { id: 'settings', label: 'Configurações', icon: Settings },
  { id: 'support', label: 'Relatar problema', icon: LifeBuoy },
];
