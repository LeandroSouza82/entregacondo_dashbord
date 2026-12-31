import type { ReactNode } from 'react';
import { CompanySubscriptionNotice } from '../CompanySubscriptionNotice';
import { MobileNav, MobileTopBar } from './MobileNav';
import { SectionTabs } from './SectionTabs';
import { Sidebar } from './Sidebar';
import { useMediaQuery } from '../../lib/useMediaQuery';
import type { ActiveTab } from './navigation';

interface DashboardLayoutProps {
  children: ReactNode;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

export function DashboardLayout({ children, activeTab, onTabChange }: DashboardLayoutProps) {
  // Só um menu existe por vez: cada um consulta os avisos de veículos.
  const desktop = useMediaQuery('(min-width: 1024px)');
  const changeTab = (tab: ActiveTab) => {
    onTabChange(tab);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="flex min-h-screen bg-surface font-sans text-slate-800 antialiased">
      {desktop ? <Sidebar activeTab={activeTab} onTabChange={changeTab} /> : <MobileTopBar />}
      <div className="flex min-w-0 flex-1 flex-col pb-24 pt-[52px] lg:pb-0 lg:pt-0">
        {activeTab !== 'settings' && activeTab !== 'support' && <CompanySubscriptionNotice />}
        <main className="flex-1 px-3.5 py-5 md:p-8">
          <div className="mx-auto w-full max-w-[1400px]">
            <SectionTabs activeTab={activeTab} onTabChange={changeTab} />
            {children}
          </div>
        </main>
      </div>
      {!desktop && <MobileNav activeTab={activeTab} onTabChange={changeTab} />}
    </div>
  );
}
