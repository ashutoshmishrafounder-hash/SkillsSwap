export type TabId = 'marketplace' | 'wallet' | 'sessions' | 'mentor';

export interface NavTab {
  id: TabId;
  label: string;
  shortLabel: string;
  description: string;
}

export const NAV_TABS: readonly NavTab[] = [
  {
    id: 'marketplace',
    label: 'Marketplace',
    shortLabel: 'Market',
    description: 'Teach what you know, learn what you need, and pay in time credits.',
  },
  {
    id: 'wallet',
    label: 'Wallet',
    shortLabel: 'Wallet',
    description: 'Inspect derived time-credit balance (10 + ledger sum) and chronological credit history.',
  },
  {
    id: 'sessions',
    label: 'My Sessions',
    shortLabel: 'Sessions',
    description: 'Track your booked, completed, and cancelled learning sessions and submit ratings.',
  },
  {
    id: 'mentor',
    label: 'Mentor Desk',
    shortLabel: 'Mentor',
    description: 'Manage your teaching offers, open time slots, and mark finished sessions as completed.',
  },
] as const;

export const APP_NAME = 'SkillSwap';
export const APP_TAGLINE = 'Skills Are Better When Shared';
export const MARKETPLACE_SUBLINE =
  'Teach what you know, learn what you need, and pay in time credits.';
export const ROLL_NUMBER_DISPLAY = 'Roll No: 2601030108';
