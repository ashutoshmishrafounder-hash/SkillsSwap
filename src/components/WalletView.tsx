import { useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  RotateCcw,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  INITIAL_CREDITS,
  buildLedgerCsv,
  getMemberBalance,
  getMemberLedger,
  getOfferTitleForLedgerEntry,
  type GyaanXData,
  type LedgerEntryType,
  type Member,
} from '../services/gyaanxService';
import { APP_NAME, type TabId } from '../types/navigation';
import { useToast } from './ToastProvider';

interface WalletViewProps {
  data: GyaanXData;
  activeMember: Member;
  onNavigateTab: (tab: TabId) => void;
}

const LEDGER_TYPE_META: Record<
  LedgerEntryType,
  {
    label: string;
    textClass: string;
    icon: typeof ArrowUpRight;
  }
> = {
  booking: {
    label: 'Booking',
    textClass: 'text-red-700',
    icon: ArrowUpRight,
  },
  refund: {
    label: 'Refund',
    textClass: 'text-amber-700',
    icon: RotateCcw,
  },
  earning: {
    label: 'Earning',
    textClass: 'text-emerald-700',
    icon: ArrowDownRight,
  },
};

function formatLedgerDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function WalletView({ data, activeMember, onNavigateTab }: WalletViewProps) {
  const { success, error } = useToast();

  const { balance, rows, totalEarned, totalSpent, totalRefunded, netDelta } = useMemo(() => {
    const entries = getMemberLedger(data, activeMember.id);
    const computedBalance = getMemberBalance(data, activeMember.id);

    let earned = 0;
    let spent = 0;
    let refunded = 0;

    for (const entry of entries) {
      if (entry.type === 'earning') earned += entry.amount;
      else if (entry.type === 'booking') spent += entry.amount; // negative
      else if (entry.type === 'refund') refunded += entry.amount;
    }

    const mappedRows = entries.map((entry) => ({
      entry,
      offerTitle: getOfferTitleForLedgerEntry(data, entry),
      formattedDate: formatLedgerDate(entry.date),
    }));

    return {
      balance: computedBalance,
      rows: mappedRows,
      totalEarned: earned,
      totalSpent: spent,
      totalRefunded: refunded,
      netDelta: earned + spent + refunded,
    };
  }, [data, activeMember.id]);

  const handleExportCsv = () => {
    if (rows.length === 0) {
      error(`No ledger transactions to export for ${activeMember.name}.`);
      return;
    }

    try {
      const csvContent = buildLedgerCsv(data, activeMember.id);
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const todayStamp = new Date(Date.now()).toISOString().slice(0, 10);
      const safeName = activeMember.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const filename = `skillswap-ledger-${safeName}-${todayStamp}.csv`;

      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      success(`Exported ${rows.length} ${APP_NAME} ledger ${rows.length === 1 ? 'entry' : 'entries'} for ${activeMember.name}.`);
    } catch {
      error('Could not generate CSV file. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{APP_NAME}</span>
            <span aria-hidden="true">·</span>
            <span>Credit Wallet</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Credit Wallet
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Derived time-credit balance and chronological transaction ledger for{' '}
            <span className="font-semibold text-slate-900">{activeMember.name}</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={rows.length === 0}
          title={
            rows.length === 0
              ? `No transactions recorded for ${activeMember.name}`
              : 'Download ledger history as CSV'
          }
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
            rows.length === 0
              ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
              : 'bg-blue-700 text-white hover:bg-blue-800 active:bg-blue-900'
          }`}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export ledger as CSV</span>
        </button>
      </section>

      {/* Balance Overview Surface (Always Derived: 10 + Sum of Ledger) */}
      <section
        aria-label="Time-credit balance summary"
        className="rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-col gap-2 border-b border-slate-200 p-6 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Current Balance ({activeMember.name})
            </p>
            <p className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-slate-950 tabular-nums sm:text-4xl">
              {balance} <span className="text-lg font-medium text-slate-500">credits</span>
            </p>
          </div>
          <p className="font-mono text-xs text-slate-500 tabular-nums">
            Formula: {INITIAL_CREDITS} starting {netDelta >= 0 ? '+' : '−'} {Math.abs(netDelta)} ledger = {balance} credits
          </p>
        </div>

        <dl className="grid grid-cols-2 divide-y divide-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <dt className="text-xs font-medium text-slate-500">Starting Credits</dt>
            <dd className="mt-1.5 font-mono text-xl font-semibold text-slate-950 tabular-nums">
              {INITIAL_CREDITS} cr
            </dd>
          </div>
          <div className="p-5">
            <dt className="text-xs font-medium text-slate-500">Total Earned</dt>
            <dd className="mt-1.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
              +{totalEarned} cr
            </dd>
          </div>
          <div className="p-5">
            <dt className="text-xs font-medium text-slate-500">Total Spent</dt>
            <dd className="mt-1.5 font-mono text-xl font-semibold text-red-700 tabular-nums">
              {totalSpent === 0 ? '0 cr' : `${totalSpent} cr`}
            </dd>
          </div>
          <div className="p-5">
            <dt className="text-xs font-medium text-slate-500">Total Refunded</dt>
            <dd className="mt-1.5 font-mono text-xl font-semibold text-amber-700 tabular-nums">
              +{totalRefunded} cr
            </dd>
          </div>
        </dl>
      </section>

      {/* Chronological Ledger Table or Empty State */}
      <section
        aria-label="Transaction ledger"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-950">
            Transaction Ledger
          </h2>
          <p className="text-xs text-slate-500 tabular-nums">
            {rows.length} {rows.length === 1 ? 'transaction' : 'transactions'} · Newest first
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
              <WalletIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-950">
              No transactions yet for {activeMember.name}
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
              Every {APP_NAME} member begins with {INITIAL_CREDITS} time-credits. Once {activeMember.name} books a session, receives a refund, or completes a mentoring session, entries will appear here automatically.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigateTab('marketplace')}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 active:bg-blue-900"
              >
                Browse Marketplace
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Data Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th scope="col" className="px-6 py-3">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Booking ID
                    </th>
                    <th scope="col" className="px-6 py-3">
                      Offer Title
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map(({ entry, offerTitle, formattedDate }) => {
                    const meta = LEDGER_TYPE_META[entry.type];
                    const TypeIcon = meta.icon;
                    const isPositive = entry.amount > 0;
                    const isNegative = entry.amount < 0;

                    return (
                      <tr
                        key={entry.id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-6 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formattedDate}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}
                          >
                            <TypeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-mono text-sm font-semibold whitespace-nowrap tabular-nums ${
                            isPositive
                              ? 'text-emerald-700'
                              : isNegative
                                ? 'text-red-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {isPositive ? `+${entry.amount}` : entry.amount} cr
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {entry.bookingId}
                        </td>
                        <td className="px-6 py-3.5 text-sm font-medium text-slate-900">
                          {offerTitle}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Ledger List */}
            <ul className="divide-y divide-slate-200 sm:hidden">
              {rows.map(({ entry, offerTitle, formattedDate }) => {
                const meta = LEDGER_TYPE_META[entry.type];
                const TypeIcon = meta.icon;
                const isPositive = entry.amount > 0;
                const isNegative = entry.amount < 0;

                return (
                  <li key={entry.id} className="space-y-2 px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}
                      >
                        <TypeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{meta.label}</span>
                      </span>
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isPositive
                            ? 'text-emerald-700'
                            : isNegative
                              ? 'text-red-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {isPositive ? `+${entry.amount}` : entry.amount} cr
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">{offerTitle}</p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      <span>{entry.bookingId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formattedDate}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
