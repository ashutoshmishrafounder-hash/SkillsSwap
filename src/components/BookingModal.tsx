import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';
import {
  MAX_ACTIVE_BOOKINGS,
  bookSlot,
  getActiveBookingCount,
  getMemberBalance,
  getMemberById,
  getOfferModalSlots,
  type Booking,
  type GyaanXData,
  type Member,
  type Offer,
} from '../services/gyaanxService';
import type { TabId } from '../types/navigation';
import { useToast } from './ToastProvider';

interface BookingModalProps {
  offer: Offer;
  data: GyaanXData;
  activeMember: Member;
  onDataChange: (nextData: GyaanXData) => void;
  onNavigateTab: (tab: TabId) => void;
  onClose: () => void;
}

interface BookingConfirmation {
  booking: Booking;
  offerTitle: string;
  mentorName: string;
  duration: number;
  newBalance: number;
}

function formatDateAndRange(
  startTime: number,
  endTime: number,
): { dateLabel: string; timeRange: string } {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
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

export function BookingModal({
  offer,
  data,
  activeMember,
  onDataChange,
  onNavigateTab,
  onClose,
}: BookingModalProps) {
  const { success, error: toastError } = useToast();
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);

  // Clear inline error when switching member
  useEffect(() => {
    setModalError(null);
  }, [activeMember.id]);

  // Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const now = Date.now();
  const mentorName = useMemo(
    () => getMemberById(data, offer.mentorId)?.name ?? 'Unknown mentor',
    [data, offer.mentorId],
  );
  const isOwnOffer = offer.mentorId === activeMember.id;
  const activeBalance = useMemo(
    () => getMemberBalance(data, activeMember.id),
    [data, activeMember.id],
  );
  const activeBookingsCount = useMemo(
    () => getActiveBookingCount(data, activeMember.id),
    [data, activeMember.id],
  );
  const { upcoming, past } = useMemo(
    () => getOfferModalSlots(offer, now),
    [offer, now],
  );

  const handleBookSlot = (slotId: string) => {
    setModalError(null);
    const result = bookSlot(activeMember.id, offer.id, slotId, Date.now());

    if (!result.ok || !result.data || !result.booking || result.newBalance === undefined) {
      const errorMsg = result.error ?? 'Could not complete booking.';
      setModalError(errorMsg);
      toastError(errorMsg);
      return;
    }

    onDataChange(result.data);
    success(
      result.message ??
        `Booked "${offer.title}" (${result.booking.bookingId}). New balance: ${result.newBalance} credits.`,
    );
    setConfirmation({
      booking: result.booking,
      offerTitle: result.offerTitle ?? offer.title,
      mentorName,
      duration: offer.duration,
      newBalance: result.newBalance,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
        {confirmation ? (
          /* Booking Confirmation State */
          <>
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="booking-modal-title"
                    className="font-display text-lg font-bold text-slate-950"
                  >
                    Booking Confirmed
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Your slot has been reserved and credits have been recorded in your ledger.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close confirmation dialog"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5">
              {(() => {
                const { dateLabel, timeRange } = formatDateAndRange(
                  confirmation.booking.startTime,
                  confirmation.booking.endTime,
                );
                return (
                  <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                      <dt className="text-xs font-medium text-slate-500">Booking ID</dt>
                      <dd className="font-mono text-sm font-bold text-blue-700">
                        {confirmation.booking.bookingId}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                      <dt className="text-xs font-medium text-slate-500">Skill</dt>
                      <dd className="text-right text-sm font-semibold text-slate-950">
                        {confirmation.offerTitle}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                      <dt className="text-xs font-medium text-slate-500">Mentor</dt>
                      <dd className="text-right text-sm font-medium text-slate-900">
                        {confirmation.mentorName}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                      <dt className="text-xs font-medium text-slate-500">Session Time</dt>
                      <dd className="text-right text-sm text-slate-900">
                        <span className="font-medium">{dateLabel}</span>
                        <span className="block font-mono text-xs text-slate-600 tabular-nums">
                          {timeRange} ({confirmation.duration} min)
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                      <dt className="text-xs font-medium text-slate-500">Credits Deducted</dt>
                      <dd className="font-mono text-sm font-semibold text-red-700 tabular-nums">
                        -{confirmation.booking.cost} cr
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 bg-slate-50 px-4 py-3.5">
                      <dt className="text-xs font-semibold text-slate-700">New Balance</dt>
                      <dd className="font-mono text-base font-bold text-slate-950 tabular-nums">
                        {confirmation.newBalance} credits
                      </dd>
                    </div>
                  </dl>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTab('wallet');
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                View Wallet
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 active:bg-blue-900"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          /* Time Slots Listing State */
          <>
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {offer.category} · {offer.level} · {offer.duration} min
                </p>
                <h2
                  id="booking-modal-title"
                  className="mt-1 font-display text-lg font-bold text-slate-950"
                >
                  {offer.title}
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Mentor: <span className="font-medium text-slate-900">{mentorName}</span>
                  {isOwnOffer && (
                    <span className="ml-1.5 text-xs font-medium text-blue-700">
                      · Your offer
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close slots dialog"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Member & Cost Context Strip */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-slate-200 bg-slate-50 px-6 py-3 text-xs text-slate-600">
              <span>
                Cost:{' '}
                <strong className="font-mono font-semibold text-slate-950 tabular-nums">
                  {offer.cost} {offer.cost === 1 ? 'credit' : 'credits'}
                </strong>
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {activeMember.name}&apos;s balance:{' '}
                  <strong className="font-mono font-semibold text-blue-700 tabular-nums">
                    {activeBalance} cr
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Active bookings: <strong className="text-slate-900">{activeBookingsCount}/{MAX_ACTIVE_BOOKINGS}</strong>
                </span>
              </div>
            </div>

            <div className="overflow-y-auto px-6 py-5 space-y-5">
              {/* Inline Error Banner inside Modal */}
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <p className="flex-1 leading-snug font-medium">{modalError}</p>
                </div>
              )}

              {/* Upcoming 7-Day Slots */}
              <div>
                <h3 className="text-xs font-semibold text-slate-700">
                  Upcoming slots (next 7 days)
                </h3>

                {upcoming.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
                    No upcoming time slots scheduled within the next 7 days.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-slate-200 rounded-lg border border-slate-200">
                    {upcoming.map((slot) => {
                      const endTime = slot.startTime + offer.duration * 60 * 1000;
                      const { dateLabel, timeRange } = formatDateAndRange(
                        slot.startTime,
                        endTime,
                      );
                      const isTaken = slot.bookedBy !== null;
                      const isBookedByMe = slot.bookedBy === activeMember.id;

                      return (
                        <li
                          key={slot.id}
                          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${
                            isTaken ? 'bg-slate-50/70' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <CalendarClock
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                isTaken ? 'text-slate-400' : 'text-blue-700'
                              }`}
                              aria-hidden="true"
                            />
                            <div>
                              <p
                                className={`text-sm font-medium ${
                                  isTaken ? 'text-slate-500' : 'text-slate-950'
                                }`}
                              >
                                {dateLabel}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-500 tabular-nums">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                <span>{timeRange}</span>
                              </p>
                              {isTaken && (
                                <p className="mt-1 text-xs font-medium text-red-700">
                                  {isBookedByMe
                                    ? 'Already booked by you'
                                    : 'Taken — this slot is no longer available'}
                                </p>
                              )}
                            </div>
                          </div>

                          {isTaken ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-xs font-semibold text-slate-500 whitespace-nowrap"
                            >
                              {isBookedByMe ? 'Booked by you' : 'Taken'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBookSlot(slot.id)}
                              className="inline-flex h-9 items-center justify-center rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-800 active:bg-blue-900"
                            >
                              Book slot
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Past Slots (Always Disabled with Explicit Reason) */}
              {past.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500">
                    Past slots
                  </h3>
                  <ul className="mt-2.5 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70">
                    {past.map((slot) => {
                      const endTime = slot.startTime + offer.duration * 60 * 1000;
                      const { dateLabel, timeRange } = formatDateAndRange(
                        slot.startTime,
                        endTime,
                      );
                      return (
                        <li
                          key={slot.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex items-start gap-3">
                            <CalendarClock
                              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-sm font-medium text-slate-500">
                                {dateLabel}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-400 tabular-nums">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                <span>{timeRange}</span>
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                This slot is in the past
                                {slot.bookedBy !== null ? ' · Session already taken' : ''}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled
                            className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-xs font-semibold text-slate-500 whitespace-nowrap"
                          >
                            Past slot
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5">
              <p className="text-xs text-slate-500">
                One learner per slot · Credits deducted immediately on booking
              </p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
