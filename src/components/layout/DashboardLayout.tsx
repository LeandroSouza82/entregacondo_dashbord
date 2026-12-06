import React, { useState } from "react";
import { Sidebar, type ActiveTab } from "./Sidebar";
import { CompanySubscriptionNotice } from '../CompanySubscriptionNotice';
import { Header } from "./Header";

interface DashboardLayoutProps {
  children: React.ReactNode;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenNewDelivery?: () => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  activeTab,
  onTabChange,
  onOpenNewDelivery,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex min-h-screen bg-surface font-sans text-slate-800 antialiased">
      <Sidebar activeTab={activeTab} onTabChange={onTabChange} open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          activeTab={activeTab}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenSettings={() => onTabChange("settings")}
          onOpenNewDelivery={onOpenNewDelivery}
          onOpenOptimizer={() => onTabChange("new_route")}
          showActions={activeTab !== "overview" && activeTab !== "new_route" && activeTab !== "deliveries"}
        />

        <CompanySubscriptionNotice />
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
