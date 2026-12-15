import { useCallback, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { MarketplaceView } from './components/MarketplaceView';
import { MentorDeskView } from './components/MentorDeskView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MySessionsView } from './components/MySessionsView';
import { ToastProvider, useToast } from './components/ToastProvider';
import { WalletView } from './components/WalletView';
import {
  getMemberBalance,
  getMemberById,
  loadActiveMemberId,
  loadData,
  resetDemoData,
  saveActiveMemberId,
  type GyaanXData,
} from './services/gyaanxService';
import { APP_NAME, APP_TAGLINE, type TabId } from './types/navigation';

function GyaanXShell() {
  const { success } = useToast();

  const [data, setData] = useState<GyaanXData>(() => loadData());
  const [activeMemberId, setActiveMemberId] = useState<string>(() =>
    loadActiveMemberId(data.members),
  );
  const [activeTab, setActiveTab] = useState<TabId>('marketplace');

  const activeMember = useMemo(() => {
    return getMemberById(data, activeMemberId) ?? data.members[0];
  }, [data, activeMemberId]);

  const activeMemberBalance = useMemo(() => {
    return getMemberBalance(data, activeMember.id);
  }, [data, activeMember.id]);

  const handleSelectMember = useCallback(
    (memberId: string) => {
      setActiveMemberId(memberId);
      saveActiveMemberId(memberId);
      const selected = getMemberById(data, memberId);
      if (selected) {
        const balance = getMemberBalance(data, selected.id);
        success(`Switched active member to ${selected.name} (${balance} credits).`);
      }
    },
    [data, success],
  );

  const handleResetDemo = useCallback(() => {
    const freshData = resetDemoData();
    const defaultMember = freshData.members[0];
    setData(freshData);
    setActiveMemberId(defaultMember.id);
    success(
      `${APP_NAME} demo data restored: ${freshData.offers.length} offers seeded for the next 7 days.`,
    );
  }, [success]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        members={data.members}
        activeMemberId={activeMember.id}
        activeMemberBalance={activeMemberBalance}
        onSelectMember={handleSelectMember}
        onResetDemo={handleResetDemo}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-10 sm:px-6 sm:pt-8 lg:px-8">
        {activeTab === 'marketplace' && (
          <MarketplaceView
            data={data}
            activeMember={activeMember}
            onDataChange={setData}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'wallet' && (
          <WalletView
            data={data}
            activeMember={activeMember}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'sessions' && (
          <MySessionsView
            data={data}
            activeMember={activeMember}
            onDataChange={setData}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'mentor' && (
          <MentorDeskView
            data={data}
            activeMember={activeMember}
            onDataChange={setData}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white pb-20 md:pb-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-display font-semibold text-slate-900">{APP_NAME}</span>
            <span aria-hidden="true">·</span>
            <span>{APP_TAGLINE}</span>
          </div>
          <span>Peer skill exchange powered by time credits</span>
        </div>
      </footer>

      <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <GyaanXShell />
    </ToastProvider>
  );
}
