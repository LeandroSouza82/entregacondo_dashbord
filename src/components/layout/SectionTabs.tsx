import { sectionTabsOf, type ActiveTab } from './navigation';

/** Abas de telas irmãs, como Entregas e Comprovantes. */
export function SectionTabs({ activeTab, onTabChange }: { activeTab: ActiveTab; onTabChange: (tab: ActiveTab) => void }) {
  const tabs = sectionTabsOf(activeTab);
  if (!tabs) return null;
  return (
    <nav aria-label="Telas desta seção" className="mb-5 flex w-full rounded-xl bg-[#E5E9F0] p-1 sm:w-fit">
      {tabs.map(tab => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            aria-current={active ? 'page' : undefined}
            className={`min-h-11 flex-1 rounded-[9px] px-5 text-sm font-bold text-navy-800 transition-colors sm:flex-none ${active ? 'bg-white shadow-sm' : 'hover:bg-white/50'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
