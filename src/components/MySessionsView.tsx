import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import {
  cancelBooking,
  getBookingRatingValue,
  getCancelRefundPreview,
  getMemberBalance,
  getMemberById,
  getOfferById,
  rateBooking,
  type Booking,
  type BookingStatus,
  type GyaanXData,
  type Member,
} from '../services/gyaanxService';
import { APP_NAME, type TabId } from '../types/navigation';
import { useToast } from './ToastProvider';

type StatusFilter = 'all' | BookingStatus;

interface MySessionsViewProps {
  data: GyaanXData;
  activeMember: Member;
  onDataChange: (nextData: GyaanXData) => void;
  onNavigateTab: (tab: TabId) => void;
}

interface EnrichedBooking {
  booking: Booking;
  offerTitle: string;
  offerCategory: string;
  mentorName: string;
  givenRating: number | null;
  refundLedgerAmount: number | null;
}

const STATUS_BADGE_STYLES: Record<
  BookingStatus,
  { label: string; className: string; icon: typeof CalendarClock }
> = {
  Booked: {
    label: 'Booked',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
    icon: CalendarClock,
  },
  Completed: {
    label: 'Completed',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: CheckCircle2,
  },
  Cancelled: {
    label: 'Cancelled',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
    icon: XCircle,
  },
};

function formatSessionDateTime(
  startTime: number,
  endTime: number,
): { dateLabel: string; timeRange: string } {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(start);
  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return {
    dateLabel,
    timeRange: `${timeFmt.format(start)} – ${timeFmt.format(end)}`,
  };
}

export function MySessionsView({
  data,
  activeMember,
  onDataChange,
  onNavigateTab,
}: MySessionsViewProps) {
  const { success, error: toastError } = useToast();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [draftRatings, setDraftRatings] = useState<Record<string, number>>({});
  const [hoveredRatings, setHoveredRatings] = useState<Record<string, number>>({});

  // Reset modal & transient UI state when switching active member
  useEffect(() => {
    setCancelTargetId(null);
    setDraftRatings({});
    setHoveredRatings({});
  }, [activeMember.id]);

  // Close cancel dialog on Escape key
  useEffect(() => {
    if (!cancelTargetId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCancelTargetId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cancelTargetId]);

  const now = Date.now();
  const activeBalance = useMemo(
    () => getMemberBalance(data, activeMember.id),
    [data, activeMember.id],
  );

  const memberBookings = useMemo<EnrichedBooking[]>(() => {
    const learnerRows = data.bookings.filter(
      (booking) => booking.learnerId === activeMember.id,
    );

    // Upcoming Booked first (soonest start first), then Completed / Cancelled newest first
    const sorted = [...learnerRows].sort((a, b) => {
      const aIsBooked = a.status === 'Booked';
      const bIsBooked = b.status === 'Booked';
      if (aIsBooked && !bIsBooked) return -1;
      if (!aIsBooked && bIsBooked) return 1;
      if (aIsBooked && bIsBooked) return a.startTime - b.startTime;
      return b.startTime - a.startTime;
    });

    return sorted.map((booking) => {
      const offer = getOfferById(data, booking.offerId);
      const mentor = getMemberById(data, booking.mentorId);
      const givenRating = getBookingRatingValue(data, booking);
      const refundEntry = data.ledger.find(
        (entry) =>
          entry.bookingId === booking.bookingId &&
          entry.memberId === activeMember.id &&
          entry.type === 'refund',
      );

      return {
        booking,
        offerTitle: offer?.title ?? 'Unknown skill offer',
        offerCategory: offer?.category ?? 'Skill',
        mentorName: mentor?.name ?? 'Unknown mentor',
        givenRating,
        refundLedgerAmount: refundEntry ? refundEntry.amount : null,
      };
    });
  }, [data, activeMember.id]);

  const counts = useMemo(() => {
    let booked = 0;
    let completed = 0;
    let cancelled = 0;
    for (const item of memberBookings) {
      if (item.booking.status === 'Booked') booked++;
      else if (item.booking.status === 'Completed') completed++;
      else if (item.booking.status === 'Cancelled') cancelled++;
    }
    return {
      all: memberBookings.length,
      Booked: booked,
      Completed: completed,
      Cancelled: cancelled,
    };
  }, [memberBookings]);

  const visibleBookings = useMemo(() => {
    if (statusFilter === 'all') return memberBookings;
    return memberBookings.filter((item) => item.booking.status === statusFilter);
  }, [memberBookings, statusFilter]);

  const cancelTarget = useMemo(
    () =>
      memberBookings.find((item) => item.booking.bookingId === cancelTargetId) ?? null,
    [memberBookings, cancelTargetId],
  );

  const cancelPreview = useMemo(() => {
    if (!cancelTarget) return null;
    return getCancelRefundPreview(cancelTarget.booking, Date.now());
  }, [cancelTarget]);

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    const result = cancelBooking(cancelTarget.booking.bookingId, Date.now());
    if (!result.ok || !result.data) {
      toastError(result.error ?? 'Could not cancel booking.');
      setCancelTargetId(null);
      return;
    }

    onDataChange(result.data);
    setCancelTargetId(null);
    success(result.message ?? 'Session cancelled.');
  };

  const handleSubmitRating = (bookingId: string) => {
    const selectedValue = draftRatings[bookingId];
    if (!selectedValue) {
      toastError('Please select a star rating from 1 to 5 before submitting.');
      return;
    }

    const result = rateBooking(bookingId, selectedValue);
    if (!result.ok || !result.data) {
      toastError(result.error ?? 'Could not submit rating.');
      return;
    }

    onDataChange(result.data);
    setDraftRatings((prev) => {
      const next = { ...prev };
      delete next[bookingId];
      return next;
    });
    success(result.message ?? 'Rating submitted.');
  };

  const filterOptions: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'Booked', label: 'Booked', count: counts.Booked },
    { id: 'Completed', label: 'Completed', count: counts.Completed },
    { id: 'Cancelled', label: 'Cancelled', count: counts.Cancelled },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{APP_NAME}</span>
            <span aria-hidden="true">·</span>
            <span>My Sessions</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            My Sessions
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Manage your upcoming booked sessions, cancel with live time-based refund calculation, and rate completed sessions.
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <p className="text-xs text-slate-500">Learner</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            {activeMember.name}{' '}
            <span className="font-mono font-medium text-blue-700 tabular-nums">
              · {activeBalance} credits
            </span>
          </p>
        </div>
      </section>

      {/* Filter Bar (when member has at least 1 booking) */}
      {memberBookings.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter sessions by status"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
        >
          {filterOptions.map((option) => {
            const isActive = statusFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setStatusFilter(option.id)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  {option.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Sessions List or Empty State */}
      {memberBookings.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-950">
            No sessions booked yet for {activeMember.name}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            When {activeMember.name} books a peer learning slot on {APP_NAME}, it will appear here with cancellation and rating controls.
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
        </section>
      ) : visibleBookings.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <h2 className="font-display text-base font-semibold text-slate-950">
            No {statusFilter.toLowerCase()} sessions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {activeMember.name} currently has no sessions with status &ldquo;{statusFilter}&rdquo;.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Show all sessions
            </button>
          </div>
        </section>
      ) : (
        <section aria-label="Booked learning sessions" className="space-y-4">
          {visibleBookings.map(
            ({
              booking,
              offerTitle,
              offerCategory,
              mentorName,
              givenRating,
              refundLedgerAmount,
            }) => {
              const badge = STATUS_BADGE_STYLES[booking.status];
              const StatusIcon = badge.icon;
              const { dateLabel, timeRange } = formatSessionDateTime(
                booking.startTime,
                booking.endTime,
              );
              const refundPreview =
                booking.status === 'Booked'
                  ? getCancelRefundPreview(booking, now)
                  : null;
              const draftStar = draftRatings[booking.bookingId] ?? 0;
              const hoverStar = hoveredRatings[booking.bookingId] ?? 0;
              const activeStarDisplay = hoverStar || draftStar;

              return (
                <article
                  key={booking.bookingId}
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    {/* Left: Session Core Details */}
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {booking.bookingId}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${badge.className}`}
                        >
                          <StatusIcon className="h-3 w-3" aria-hidden="true" />
                          <span>{badge.label}</span>
                        </span>
                        <span className="text-xs text-slate-500">{offerCategory}</span>
                      </div>

                      <h2 className="font-display text-base font-semibold text-slate-950 sm:text-lg">
                        {offerTitle}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
                        <span>
                          Mentor:{' '}
                          <strong className="font-medium text-slate-900">{mentorName}</strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>
                            {dateLabel} · {timeRange}
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {booking.cost} {booking.cost === 1 ? 'credit' : 'credits'}
                        </span>
                      </div>
                    </div>

                    {/* Right: Status-Specific Action Controls */}
                    <div className="flex shrink-0 flex-col items-start gap-2 border-t border-slate-100 pt-4 lg:items-end lg:border-t-0 lg:pt-0">
                      {booking.status === 'Booked' && refundPreview && (
                        <>
                          {refundPreview.canCancel ? (
                            <div className="flex flex-col items-start gap-1.5 lg:items-end">
                              <button
                                type="button"
                                onClick={() => setCancelTargetId(booking.bookingId)}
                                className="inline-flex h-10 items-center justify-center rounded-lg border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 whitespace-nowrap transition-colors hover:border-red-300 hover:bg-red-50 active:bg-red-100"
                              >
                                Cancel Session
                              </button>
                              <p className="text-xs text-slate-500">
                                {refundPreview.refundPercent === 100
                                  ? `100% refund (${refundPreview.refundAmount} cr) if cancelled now`
                                  : `Starts in <2h · 50% refund (${refundPreview.refundAmount} cr)`}
                              </p>
                            </div>
                          ) : (
                            <div className="text-left lg:text-right">
                              <button
                                type="button"
                                disabled
                                className="inline-flex h-10 cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-4 text-xs font-semibold text-slate-500 whitespace-nowrap"
                              >
                                Cancel unavailable
                              </button>
                              <p className="mt-1 text-xs text-slate-500">
                                {refundPreview.reason}
                              </p>
                            </div>
                          )}
                        </>
                      )}

                      {booking.status === 'Completed' && (
                        <>
                          {booking.rated ? (
                            <div className="flex flex-col items-start gap-1 lg:items-end">
                              <div
                                className="inline-flex items-center gap-1"
                                aria-label={`Rated ${givenRating ?? 0} out of 5 stars`}
                              >
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`h-4 w-4 ${
                                      star <= (givenRating ?? 0)
                                        ? 'fill-amber-500 text-amber-500'
                                        : 'text-slate-300'
                                    }`}
                                    aria-hidden="true"
                                  />
                                ))}
                                <span className="ml-1.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {givenRating ?? '—'}/5
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">Rating submitted</p>
                            </div>
                          ) : (
                            <div className="flex flex-col items-start gap-2.5 lg:items-end">
                              <p className="text-xs font-medium text-slate-700">
                                Rate this completed session:
                              </p>
                              <div className="flex flex-wrap items-center gap-3">
                                <div
                                  className="inline-flex items-center gap-0.5"
                                  role="group"
                                  aria-label={`Rate ${offerTitle}`}
                                  onMouseLeave={() =>
                                    setHoveredRatings((prev) => ({
                                      ...prev,
                                      [booking.bookingId]: 0,
                                    }))
                                  }
                                >
                                  {[1, 2, 3, 4, 5].map((star) => {
                                    const filled = star <= activeStarDisplay;
                                    return (
                                      <button
                                        key={star}
                                        type="button"
                                        aria-label={`Rate ${star} out of 5 stars`}
                                        aria-pressed={draftStar === star}
                                        onMouseEnter={() =>
                                          setHoveredRatings((prev) => ({
                                            ...prev,
                                            [booking.bookingId]: star,
                                          }))
                                        }
                                        onClick={() =>
                                          setDraftRatings((prev) => ({
                                            ...prev,
                                            [booking.bookingId]: star,
                                          }))
                                        }
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-amber-50"
                                      >
                                        <Star
                                          className={`h-5 w-5 transition-colors ${
                                            filled
                                              ? 'fill-amber-500 text-amber-500'
                                              : 'text-slate-300'
                                          }`}
                                          aria-hidden="true"
                                        />
                                      </button>
                                    );
                                  })}
                                </div>

                                <button
                                  type="button"
                                  disabled={draftStar === 0}
                                  onClick={() => handleSubmitRating(booking.bookingId)}
                                  className={`inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                                    draftStar === 0
                                      ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                                      : 'bg-blue-700 text-white hover:bg-blue-800 active:bg-blue-900'
                                  }`}
                                >
                                  Submit Rating
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {booking.status === 'Cancelled' && (
                        <div className="text-left lg:text-right">
                          <p className="text-xs font-medium text-slate-600">
                            Slot released
                          </p>
                          {refundLedgerAmount !== null && (
                            <p className="mt-0.5 font-mono text-xs font-semibold text-amber-700 tabular-nums">
                              +{refundLedgerAmount}{' '}
                              {refundLedgerAmount === 1 ? 'credit' : 'credits'} refunded
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            },
          )}
        </section>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelTarget && cancelPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCancelTargetId(null);
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="cancel-dialog-title"
                    className="font-display text-base font-bold text-slate-950"
                  >
                    Confirm Session Cancellation
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {cancelTarget.booking.bookingId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetId(null)}
                aria-label="Close cancellation dialog"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-950">
                  {cancelTarget.offerTitle}
                </p>
                <p className="text-xs text-slate-600">
                  Mentor: {cancelTarget.mentorName} ·{' '}
                  {
                    formatSessionDateTime(
                      cancelTarget.booking.startTime,
                      cancelTarget.booking.endTime,
                    ).dateLabel
                  }{' '}
                  ({formatSessionDateTime(
                    cancelTarget.booking.startTime,
                    cancelTarget.booking.endTime,
                  ).timeRange})
                </p>
              </div>

              {cancelPreview.canCancel ? (
                <div
                  className={`rounded-lg border p-4 text-sm ${
                    cancelPreview.refundPercent === 100
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-amber-200 bg-amber-50 text-amber-950'
                  }`}
                >
                  <p className="font-semibold">
                    {cancelPreview.refundPercent === 100
                      ? 'Full Refund (100%)'
                      : 'Late Cancellation — Partial Refund (50%)'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {cancelPreview.refundPercent === 100
                      ? 'This session starts 2 hours or more from now. Cancelling now returns 100% of your credits and frees the slot for other learners.'
                      : 'This session starts in less than 2 hours. Cancelling now refunds 50% of the session cost (rounded down) and frees the slot.'}
                  </p>
                  <dl className="mt-3 flex items-center justify-between border-t border-black/10 pt-3 font-mono text-xs tabular-nums">
                    <div>
                      <dt className="text-slate-600">Refund amount</dt>
                      <dd className="mt-0.5 text-sm font-bold">
                        +{cancelPreview.refundAmount}{' '}
                        {cancelPreview.refundAmount === 1 ? 'credit' : 'credits'}
                      </dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-slate-600">New balance</dt>
                      <dd className="mt-0.5 text-sm font-bold">
                        {activeBalance + cancelPreview.refundAmount} credits
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                  {cancelPreview.reason}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setCancelTargetId(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Keep Session
              </button>
              <button
                type="button"
                disabled={!cancelPreview.canCancel}
                onClick={handleConfirmCancel}
                className={`inline-flex h-10 items-center justify-center rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition-colors ${
                  cancelPreview.canCancel
                    ? 'bg-red-700 text-white hover:bg-red-800 active:bg-red-900'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500'
                }`}
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
