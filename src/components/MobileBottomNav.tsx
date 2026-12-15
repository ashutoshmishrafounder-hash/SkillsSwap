import { CalendarCheck2, GraduationCap, Store, Wallet } from 'lucide-react';
import { NAV_TABS, type TabId } from '../types/navigation';

interface MobileBottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const TAB_ICONS: Record<TabId, typeof Store> = {
  marketplace: Store,
  wallet: Wallet,
  sessions: CalendarCheck2,
  mentor: GraduationCap,
};

export function MobileBottomNav({ activeTab, onSelectTab }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white md:hidden"
    >
      <div className="grid grid-cols-4">
        {NAV_TABS.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? 'text-blue-700'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-3 left-3 h-0.5 bg-blue-700"
                />
              )}
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
