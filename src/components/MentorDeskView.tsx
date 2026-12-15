import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  Plus,
  Star,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  OFFER_CATEGORIES,
  completeBooking,
  createOffer,
  getMemberBalance,
  getMemberById,
  getMentorLeaderboard,
  getOfferAverageRating,
  getOfferById,
  getOpenSlotCount,
  type BookingStatus,
  type CreateOfferValidationErrors,
  type GyaanXData,
  type Member,
  type SkillLevel,
} from '../services/gyaanxService';
import { APP_NAME } from '../types/navigation';
import { useToast } from './ToastProvider';

interface MentorDeskViewProps {
  data: GyaanXData;
  activeMember: Member;
  onDataChange: (nextData: GyaanXData) => void;
}

const SKILL_LEVELS: readonly SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced'] as const;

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

function formatDateTimeRange(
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

export function MentorDeskView({
  data,
  activeMember,
  onDataChange,
}: MentorDeskViewProps) {
  const { success, error: toastError } = useToast();

  // Create Offer Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const [duration, setDuration] = useState('60');
  const [cost, setCost] = useState('2');
  const [slotValues, setSlotValues] = useState<string[]>(['']);
  const [fieldErrors, setFieldErrors] = useState<CreateOfferValidationErrors>({});
  const [rowErrorMap, setRowErrorMap] = useState<Record<string, string>>({});

  // Clear transient errors when switching members
  useEffect(() => {
    setFieldErrors({});
    setRowErrorMap({});
  }, [activeMember.id]);

  const now = Date.now();
  const activeBalance = useMemo(
    () => getMemberBalance(data, activeMember.id),
    [data, activeMember.id],
  );

  // Bookings on active mentor's offers, sorted by start time ascending
  const mentorBookings = useMemo(() => {
    return data.bookings
      .filter((booking) => booking.mentorId === activeMember.id)
      .sort((a, b) => a.startTime - b.startTime)
      .map((booking) => {
        const offer = getOfferById(data, booking.offerId);
        const learner = getMemberById(data, booking.learnerId);
        return {
          booking,
          offerTitle: offer?.title ?? 'Unknown skill offer',
          learnerName: learner?.name ?? 'Unknown learner',
          hasStarted: now > booking.startTime,
        };
      });
  }, [data, activeMember.id, now]);

  // Active mentor's own offers
  const myOffers = useMemo(() => {
    return data.offers
      .filter((offer) => offer.mentorId === activeMember.id)
      .map((offer) => {
        const openSlots = getOpenSlotCount(offer, now);
        return {
          offer,
          avgRating: getOfferAverageRating(offer),
          openSlots,
          totalSlots: offer.slots.length,
        };
      });
  }, [data, activeMember.id, now]);

  // Live peer mentor leaderboard
  const leaderboard = useMemo(() => getMentorLeaderboard(data), [data]);

  const handleAddSlotRow = () => {
    setSlotValues((prev) => [...prev, '']);
    if (fieldErrors.slots) {
      setFieldErrors((prev) => ({ ...prev, slots: undefined }));
    }
  };

  const handleUpdateSlotRow = (index: number, value: string) => {
    setSlotValues((prev) => prev.map((item, idx) => (idx === index ? value : item)));
    if (fieldErrors.slots) {
      setFieldErrors((prev) => ({ ...prev, slots: undefined }));
    }
  };

  const handleRemoveSlotRow = (index: number) => {
    setSlotValues((prev) => prev.filter((_, idx) => idx !== index));
    if (fieldErrors.slots) {
      setFieldErrors((prev) => ({ ...prev, slots: undefined }));
    }
  };

  const handleCreateOffer = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsedDuration = Number(duration);
    const parsedCost = cost.trim() === '' ? NaN : Number(cost);

    // If every slot input is empty, pass [] so service returns "Please add at least one time slot."
    const nonEmptyCount = slotValues.filter((val) => val.trim().length > 0).length;
    const slotTimestamps =
      nonEmptyCount === 0
        ? []
        : slotValues.map((val) =>
            val.trim().length === 0 ? NaN : new Date(val).getTime(),
          );

    const result = createOffer(
      activeMember.id,
      {
        title,
        category,
        level,
        duration: parsedDuration,
        cost: parsedCost,
        slotTimestamps,
      },
      Date.now(),
    );

    if (!result.ok || !result.data) {
      setFieldErrors(result.fieldErrors ?? {});
      toastError(result.error ?? 'Could not create offer. Please check the form.');
      return;
    }

    onDataChange(result.data);
    setTitle('');
    setCategory('');
    setLevel('');
    setDuration('60');
    setCost('2');
    setSlotValues(['']);
    setFieldErrors({});
    success(result.message ?? 'New skill offer published to the Marketplace.');
  };

  const handleCompleteBooking = (bookingId: string) => {
    setRowErrorMap((prev) => {
      const next = { ...prev };
      delete next[bookingId];
      return next;
    });

    const result = completeBooking(bookingId, Date.now());
    if (!result.ok || !result.data) {
      const msg = result.error ?? 'Could not mark session as completed.';
      setRowErrorMap((prev) => ({ ...prev, [bookingId]: msg }));
      toastError(msg);
      return;
    }

    onDataChange(result.data);
    success(result.message ?? 'Session marked as completed.');
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <section className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{APP_NAME}</span>
            <span aria-hidden="true">·</span>
            <span>Mentor Desk</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Mentor Desk
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Publish new peer skill offers, manage incoming bookings on your sessions, and earn credits upon completion.
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <p className="text-xs text-slate-500">Mentoring as</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            {activeMember.name}{' '}
            <span className="font-mono font-medium text-blue-700 tabular-nums">
              · {activeBalance} credits
            </span>
          </p>
        </div>
      </section>

      {/* Main 2-Column Workspace: Create Offer + Bookings on My Offers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Create Offer Form */}
        <section
          aria-labelledby="create-offer-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
        >
          <div className="border-b border-slate-100 pb-4">
            <h2
              id="create-offer-heading"
              className="font-display text-lg font-semibold text-slate-950"
            >
              Create Offer
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              New offers appear immediately in the Marketplace under {activeMember.name}.
            </p>
          </div>

          <form onSubmit={handleCreateOffer} noValidate className="mt-5 space-y-4">
            {/* Title */}
            <div>
              <label
                htmlFor="offer-title"
                className="block text-xs font-semibold text-slate-700"
              >
                Offer Title
              </label>
              <input
                id="offer-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) {
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }
                }}
                placeholder="e.g. Async JavaScript & Debugging Clinic"
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? 'offer-title-error' : undefined}
                className={`mt-1.5 h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors ${
                  fieldErrors.title
                    ? 'border-red-400 focus:border-red-600'
                    : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
                }`}
              />
              {fieldErrors.title && (
                <p id="offer-title-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            {/* Category & Level */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="offer-category"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Category
                </label>
                <select
                  id="offer-category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    if (fieldErrors.category) {
                      setFieldErrors((prev) => ({ ...prev, category: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.category)}
                  aria-describedby={fieldErrors.category ? 'offer-category-error' : undefined}
                  className={`mt-1.5 h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 transition-colors ${
                    fieldErrors.category
                      ? 'border-red-400 focus:border-red-600'
                      : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
                  }`}
                >
                  <option value="">Select category...</option>
                  {OFFER_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {fieldErrors.category && (
                  <p id="offer-category-error" className="mt-1 text-xs font-medium text-red-700">
                    {fieldErrors.category}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="offer-level"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Level
                </label>
                <select
                  id="offer-level"
                  value={level}
                  onChange={(e) => {
                    setLevel(e.target.value);
                    if (fieldErrors.level) {
                      setFieldErrors((prev) => ({ ...prev, level: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.level)}
                  aria-describedby={fieldErrors.level ? 'offer-level-error' : undefined}
                  className={`mt-1.5 h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 transition-colors ${
                    fieldErrors.level
                      ? 'border-red-400 focus:border-red-600'
                      : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
                  }`}
                >
                  <option value="">Select level...</option>
                  {SKILL_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                {fieldErrors.level && (
                  <p id="offer-level-error" className="mt-1 text-xs font-medium text-red-700">
                    {fieldErrors.level}
                  </p>
                )}
              </div>
            </div>

            {/* Duration & Credit Cost */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="offer-duration"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Duration
                </label>
                <select
                  id="offer-duration"
                  value={duration}
                  onChange={(e) => {
                    setDuration(e.target.value);
                    if (fieldErrors.duration) {
                      setFieldErrors((prev) => ({ ...prev, duration: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.duration)}
                  aria-describedby={fieldErrors.duration ? 'offer-duration-error' : undefined}
                  className={`mt-1.5 h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 transition-colors ${
                    fieldErrors.duration
                      ? 'border-red-400 focus:border-red-600'
                      : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
                  }`}
                >
                  <option value="30">30 minutes</option>
                  <option value="60">60 minutes</option>
                </select>
                {fieldErrors.duration && (
                  <p id="offer-duration-error" className="mt-1 text-xs font-medium text-red-700">
                    {fieldErrors.duration}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="offer-cost"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Credit Cost (1–5)
                </label>
                <input
                  id="offer-cost"
                  type="number"
                  step="any"
                  inputMode="numeric"
                  value={cost}
                  onChange={(e) => {
                    setCost(e.target.value);
                    if (fieldErrors.cost) {
                      setFieldErrors((prev) => ({ ...prev, cost: undefined }));
                    }
                  }}
                  placeholder="1 to 5"
                  aria-invalid={Boolean(fieldErrors.cost)}
                  aria-describedby={fieldErrors.cost ? 'offer-cost-error' : undefined}
                  className={`mt-1.5 h-10 w-full rounded-lg border bg-white px-3 font-mono text-sm text-slate-900 tabular-nums transition-colors ${
                    fieldErrors.cost
                      ? 'border-red-400 focus:border-red-600'
                      : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
                  }`}
                />
                {fieldErrors.cost && (
                  <p id="offer-cost-error" className="mt-1 text-xs font-medium text-red-700">
                    {fieldErrors.cost}
                  </p>
                )}
              </div>
            </div>

            {/* Dynamic Time Slots */}
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="offer-slot-0"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Time Slots (future dates)
                </label>
                <button
                  type="button"
                  onClick={handleAddSlotRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add another slot</span>
                </button>
              </div>

              {slotValues.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-500">
                  No slots added. Click &ldquo;Add another slot&rdquo; above.
                </p>
              ) : (
                <div className="space-y-2">
                  {slotValues.map((slotVal, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <label htmlFor={`offer-slot-${index}`} className="sr-only">
                        Time slot {index + 1}
                      </label>
                      <input
                        id={`offer-slot-${index}`}
                        type="datetime-local"
                        value={slotVal}
                        onChange={(e) => handleUpdateSlotRow(index, e.target.value)}
                        aria-invalid={Boolean(fieldErrors.slots)}
                        className={`h-10 min-w-0 flex-1 rounded-lg border bg-white px-3 font-mono text-xs text-slate-900 transition-colors ${
                          fieldErrors.slots
                            ? 'border-red-400 focus:border-red-600'
                            : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveSlotRow(index)}
                        aria-label={`Remove time slot ${index + 1}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {fieldErrors.slots && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {fieldErrors.slots}
                </p>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 active:bg-blue-900"
              >
                Publish Skill Offer
              </button>
            </div>
          </form>
        </section>

        {/* Right: Bookings on My Offers */}
        <section
          aria-labelledby="mentor-bookings-heading"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
            <div>
              <h2
                id="mentor-bookings-heading"
                className="font-display text-lg font-semibold text-slate-950"
              >
                Bookings on My Offers
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Sorted by start time ascending · Mentors earn credits only when marked completed
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
              {mentorBookings.length} {mentorBookings.length === 1 ? 'booking' : 'bookings'}
            </span>
          </div>

          {mentorBookings.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-950">
                No peer bookings yet
              </h3>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
                When learners reserve a slot on {activeMember.name}&apos;s offers, their sessions will appear here for completion.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {mentorBookings.map(({ booking, offerTitle, learnerName, hasStarted }) => {
                const badge = STATUS_BADGE_STYLES[booking.status];
                const StatusIcon = badge.icon;
                const { dateLabel, timeRange } = formatDateTimeRange(
                  booking.startTime,
                  booking.endTime,
                );
                const rowError = rowErrorMap[booking.bookingId];

                return (
                  <li key={booking.bookingId} className="px-6 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {booking.bookingId}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${badge.className}`}
                          >
                            <StatusIcon className="h-3 w-3" aria-hidden="true" />
                            <span>{badge.label}</span>
                          </span>
                          {booking.status === 'Booked' && hasStarted && (
                            <span className="text-xs font-semibold text-emerald-700">
                              Ready to complete
                            </span>
                          )}
                        </div>

                        <p className="font-display text-sm font-semibold text-slate-950 sm:text-base">
                          {offerTitle}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span>
                            Learner:{' '}
                            <strong className="font-medium text-slate-900">
                              {learnerName}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-700 tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>
                              {dateLabel} · {timeRange}
                            </span>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            +{booking.cost} cr
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {booking.status === 'Booked' ? (
                          <button
                            type="button"
                            onClick={() => handleCompleteBooking(booking.bookingId)}
                            className={`inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                              hasStarted
                                ? 'bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900'
                                : 'border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50'
                            }`}
                          >
                            Mark as Completed
                          </button>
                        ) : booking.status === 'Completed' ? (
                          <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                            +{booking.cost} cr earned
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">Cancelled by learner</span>
                        )}
                      </div>
                    </div>

                    {rowError && (
                      <div
                        role="alert"
                        className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />
                        <span>{rowError}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Mentor's Own Published Offers */}
      <section
        aria-labelledby="my-offers-heading"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="my-offers-heading"
              className="font-display text-lg font-semibold text-slate-950"
            >
              My Published Offers
            </h2>
            <p className="text-xs text-slate-500">
              All offers currently listed by {activeMember.name} in the Marketplace
            </p>
          </div>
          <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
            {myOffers.length} {myOffers.length === 1 ? 'offer' : 'offers'}
          </span>
        </div>

        {myOffers.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              {activeMember.name} has not published any {APP_NAME} offers yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use the Create Offer form above to publish your first teaching session.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {myOffers.map(({ offer, avgRating, openSlots, totalSlots }) => (
              <article
                key={offer.id}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex min-h-[1.375rem] items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{offer.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{offer.level}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{offer.duration} min</span>
                  </div>
                  {openSlots === 0 && (
                    <span className="inline-flex shrink-0 items-center rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 whitespace-nowrap">
                      Fully Booked
                    </span>
                  )}
                </div>

                <h3 className="mt-2.5 min-h-[2.75rem] line-clamp-2 font-display text-base font-semibold leading-snug text-slate-950">
                  {offer.title}
                </h3>

                <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3.5 text-xs">
                  <div>
                    <dt className="text-slate-500">Cost</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                      {offer.cost} cr
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Rating</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {avgRating !== null ? (
                        <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums">
                          <Star
                            className="h-3.5 w-3.5 fill-amber-500 text-amber-500"
                            aria-hidden="true"
                          />
                          <span>{avgRating.toFixed(1)}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">No ratings yet</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Open / Total</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                      <span className={openSlots === 0 ? 'text-red-700' : 'text-emerald-700'}>
                        {openSlots}
                      </span>
                      <span className="text-slate-400"> / {totalSlots}</span>
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Live Peer Mentor Leaderboard */}
      <section
        aria-labelledby="mentor-leaderboard-heading"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <h2
              id="mentor-leaderboard-heading"
              className="font-display text-base font-semibold text-slate-950"
            >
              Peer Mentor Leaderboard
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Derived live from completed sessions, ratings, and ledger earnings
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th scope="col" className="px-6 py-3">
                  Rank
                </th>
                <th scope="col" className="px-4 py-3">
                  Mentor
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Offers
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Completed
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Avg Rating
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Credits Earned
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {leaderboard.map((row, idx) => {
                const isCurrent = row.mentorId === activeMember.id;
                return (
                  <tr
                    key={row.mentorId}
                    className={isCurrent ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'}
                  >
                    <td className="px-6 py-3 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-950">
                      {row.mentorName}
                      {isCurrent && (
                        <span className="ml-1.5 text-xs font-medium text-blue-700">
                          · You
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {row.offersCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {row.completedSessions}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {row.averageRating !== null
                        ? `${row.averageRating.toFixed(1)} (${row.ratingCount})`
                        : '—'}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      +{row.creditsEarned} cr
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
