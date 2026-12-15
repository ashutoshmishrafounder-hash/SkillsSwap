import { RotateCcw, Users } from 'lucide-react';
import type { Member } from '../services/gyaanxService';
import {
  APP_NAME,
  APP_TAGLINE,
  NAV_TABS,
  ROLL_NUMBER_DISPLAY,
  type TabId,
} from '../types/navigation';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  members: Member[];
  activeMemberId: string;
  activeMemberBalance: number;
  onSelectMember: (memberId: string) => void;
  onResetDemo: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  members,
  activeMemberId,
  activeMemberBalance,
  onSelectMember,
  onResetDemo,
}: HeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white md:sticky md:top-0 md:z-30">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Main Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3 md:flex-nowrap">
          {/* Brand Logo + Desktop Tagline + Prominent Roll Number */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectTab('marketplace')}
              className="group text-left shrink-0"
            >
              <span className="block font-display text-lg font-bold leading-tight tracking-tight text-slate-950 whitespace-nowrap transition-colors group-hover:text-blue-700">
                {APP_NAME}
              </span>
              <span className="hidden md:block text-[11px] font-normal leading-tight text-slate-500 whitespace-nowrap">
                {APP_TAGLINE}
              </span>
            </button>
            <span className="h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs font-medium text-slate-700 whitespace-nowrap truncate">
              {ROLL_NUMBER_DISPLAY}
            </span>
          </div>

          {/* Desktop Navigation (large screens inline) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-blue-700'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 -bottom-[15px] left-0 h-0.5 bg-blue-700"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Controls: Member Switcher + Reset Demo */}
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="member-switcher" className="sr-only">
                Switch active member
              </label>
              <div className="relative flex items-center">
                <Users
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500"
                  aria-hidden="true"
                />
                <select
                  id="member-switcher"
                  value={activeMemberId}
                  onChange={(e) => onSelectMember(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white pr-8 pl-8 text-sm font-medium text-slate-900 transition-colors hover:border-slate-400 focus:border-blue-700"
                >
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </div>
              <span
                className="font-mono text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap shrink-0"
                title="Computed as 10 base credits plus sum of ledger entries"
              >
                {activeMemberBalance} cr
              </span>
            </div>

            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:border-slate-400 hover:bg-slate-50 active:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>Reset Demo</span>
            </button>
          </div>
        </div>

        {/* Tablet Navigation Row (md only; lg uses inline nav, mobile uses bottom tab bar) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex lg:hidden items-center gap-6 border-t border-slate-100"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-blue-700'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
