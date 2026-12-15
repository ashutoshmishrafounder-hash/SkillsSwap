/**
 * GyaanX – Single Source of Truth Service Module
 *
 * All data types, localStorage persistence, seed data generation, balance
 * derivation, and booking / cancel / complete / rate / offer mutations live
 * strictly in this module so wallet balances and ledger entries can never
 * disagree.
 */

export const STORAGE_KEY = 'skillswap_v2_data';
export const ACTIVE_MEMBER_KEY = 'skillswap_v2_active_member';
export const INITIAL_CREDITS = 10;

export type OfferCategory =
  | 'Programming'
  | 'Design'
  | 'Music'
  | 'Languages'
  | 'Maths'
  | 'Productivity';

export const OFFER_CATEGORIES: readonly OfferCategory[] = [
  'Programming',
  'Design',
  'Music',
  'Languages',
  'Maths',
  'Productivity',
] as const;

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type SessionDuration = 30 | 60;
export type SessionCost = 1 | 2 | 3 | 4 | 5;
export type BookingStatus = 'Booked' | 'Completed' | 'Cancelled';
export type LedgerEntryType = 'booking' | 'refund' | 'earning';

export interface Member {
  id: string;
  name: string;
}

export interface OfferRating {
  sessionId: string;
  value: number;
}

export interface Slot {
  id: string;
  startTime: number; // Unix timestamp in milliseconds
  bookedBy: string | null; // null or memberId
}

export interface Offer {
  id: string;
  title: string;
  mentorId: string;
  category: OfferCategory;
  level: SkillLevel;
  duration: SessionDuration;
  cost: SessionCost;
  ratings: OfferRating[];
  slots: Slot[];
}

export interface Booking {
  bookingId: string; // Unique identifier, e.g. "BK-100401"
  offerId: string;
  slotId: string;
  learnerId: string;
  mentorId: string;
  startTime: number;
  endTime: number;
  cost: number;
  status: BookingStatus;
  rated: boolean;
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  type: LedgerEntryType;
  amount: number; // Negative for booking, positive for refund/earning
  date: number; // Unix timestamp in milliseconds
  bookingId: string;
  description: string;
}

export interface GyaanXData {
  members: Member[];
  offers: Offer[];
  bookings: Booking[];
  ledger: LedgerEntry[];
  seededAt: number;
}

export interface ServiceResult<T = GyaanXData> {
  ok: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface BookSlotResult extends ServiceResult<GyaanXData> {
  booking?: Booking;
  newBalance?: number;
  offerTitle?: string;
}

export interface CancelRefundPreview {
  canCancel: boolean;
  reason?: string;
  refundAmount: number;
  refundPercent: 0 | 50 | 100;
  isWithinTwoHours: boolean;
}

export interface CancelBookingResult extends ServiceResult<GyaanXData> {
  booking?: Booking;
  refundAmount?: number;
  refundPercent?: 0 | 50 | 100;
  newBalance?: number;
}

export interface RateBookingResult extends ServiceResult<GyaanXData> {
  booking?: Booking;
  averageRating?: number | null;
}

export interface CreateOfferInput {
  title: string;
  category: string;
  level: string;
  duration: number;
  cost: number;
  slotTimestamps: number[];
}

export interface CreateOfferValidationErrors {
  title?: string;
  category?: string;
  level?: string;
  duration?: string;
  cost?: string;
  slots?: string;
}

export interface CreateOfferResult extends ServiceResult<GyaanXData> {
  offer?: Offer;
  fieldErrors?: CreateOfferValidationErrors;
}

export interface CompleteBookingResult extends ServiceResult<GyaanXData> {
  booking?: Booking;
  mentorNewBalance?: number;
}

export interface MentorLeaderboardRow {
  mentorId: string;
  mentorName: string;
  offersCount: number;
  completedSessions: number;
  creditsEarned: number;
  averageRating: number | null;
  ratingCount: number;
}

export const MAX_ACTIVE_BOOKINGS = 3;
export const BOOKING_WINDOW_DAYS = 7;

export const SEED_MEMBERS: readonly Member[] = [
  { id: 'mem_aarav', name: 'Aarav' },
  { id: 'mem_priya', name: 'Priya' },
  { id: 'mem_rohan', name: 'Rohan' },
  { id: 'mem_sneha', name: 'Sneha' },
  { id: 'mem_kabir', name: 'Kabir' },
] as const;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const TWO_HOURS_MS = 2 * HOUR_MS;

/**
 * Computes a clean half-hour aligned timestamp relative to `now`.
 * Positive offsets are guaranteed to stay in the future (> now) and
 * negative offsets stay strictly in the past (< now).
 */
function offsetTimestamp(now: number, hoursFromNow: number, halfHour = false): number {
  const baseHour = Math.ceil(now / HOUR_MS) * HOUR_MS;
  const raw = baseHour + hoursFromNow * HOUR_MS + (halfHour ? 30 * MINUTE_MS : 0);
  if (hoursFromNow >= 0 && raw <= now + 30 * MINUTE_MS) {
    return baseHour + HOUR_MS + (halfHour ? 30 * MINUTE_MS : 0);
  }
  return raw;
}

/**
 * Generates a unique booking ID formatted as "BK-XXXXXX".
 */
export function generateBookingId(existingBookings: Booking[]): string {
  const existingIds = new Set(existingBookings.map((b) => b.bookingId));
  let candidate = '';
  do {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    candidate = `BK-${randomNum}`;
  } while (existingIds.has(candidate));
  return candidate;
}

/**
 * Balance is NEVER stored. Always derived as:
 * INITIAL_CREDITS (10) + sum of that member's ledger amounts.
 */
export function getMemberBalance(data: GyaanXData, memberId: string): number {
  const ledgerSum = data.ledger
    .filter((entry) => entry.memberId === memberId)
    .reduce((total, entry) => total + entry.amount, 0);
  return INITIAL_CREDITS + ledgerSum;
}

/**
 * Returns the ledger entries for a member sorted newest-first.
 */
export function getMemberLedger(data: GyaanXData, memberId: string): LedgerEntry[] {
  return data.ledger
    .filter((entry) => entry.memberId === memberId)
    .sort((a, b) => b.date - a.date);
}

/**
 * Looks up a member by ID.
 */
export function getMemberById(data: GyaanXData, memberId: string): Member | undefined {
  return data.members.find((member) => member.id === memberId);
}

/**
 * Looks up an offer by ID.
 */
export function getOfferById(data: GyaanXData, offerId: string): Offer | undefined {
  return data.offers.find((offer) => offer.id === offerId);
}

/**
 * Returns future, unbooked slots for an offer sorted chronologically.
 */
export function getOpenSlots(offer: Offer, now: number = Date.now()): Slot[] {
  return offer.slots
    .filter((slot) => slot.startTime > now && slot.bookedBy === null)
    .sort((a, b) => a.startTime - b.startTime);
}

/**
 * Returns the count of future, unbooked slots for an offer.
 */
export function getOpenSlotCount(offer: Offer, now: number = Date.now()): number {
  return getOpenSlots(offer, now).length;
}

/**
 * Returns slots to display in the booking modal:
 * - Upcoming slots (sorted earliest first), including taken slots
 * - Past slots (sorted most recent first) so past slots can be shown disabled with a reason
 */
export function getOfferModalSlots(
  offer: Offer,
  now: number = Date.now(),
): { upcoming: Slot[]; past: Slot[] } {
  const upcoming = offer.slots
    .filter((slot) => slot.startTime > now)
    .sort((a, b) => a.startTime - b.startTime);
  const past = offer.slots
    .filter((slot) => slot.startTime <= now)
    .sort((a, b) => b.startTime - a.startTime);
  return { upcoming, past };
}

/**
 * Returns the number of active ("Booked") sessions for a learner.
 */
export function getActiveBookingCount(data: GyaanXData, learnerId: string): number {
  return data.bookings.filter(
    (booking) => booking.learnerId === learnerId && booking.status === 'Booked',
  ).length;
}

/**
 * Computes the average rating for an offer, or null if unrated.
 */
export function getOfferAverageRating(offer: Offer): number | null {
  if (offer.ratings.length === 0) return null;
  const sum = offer.ratings.reduce((acc, item) => acc + item.value, 0);
  return Math.round((sum / offer.ratings.length) * 10) / 10;
}

/**
 * Looks up the star rating (1-5) submitted for a specific booking, or null.
 */
export function getBookingRatingValue(
  data: GyaanXData,
  booking: Booking,
): number | null {
  const offer = getOfferById(data, booking.offerId);
  if (!offer) return null;
  const match = offer.ratings.find((r) => r.sessionId === booking.bookingId);
  return match ? match.value : null;
}

/**
 * Computes the cancellation refund eligibility and amount using the real current time:
 * - Only Booked sessions can be cancelled.
 * - >= 2 hours before startTime -> 100% refund.
 * - < 2 hours before startTime (and not yet started) -> 50% refund rounded down with Math.floor.
 */
export function getCancelRefundPreview(
  booking: Booking,
  now: number = Date.now(),
): CancelRefundPreview {
  if (booking.status !== 'Booked') {
    return {
      canCancel: false,
      reason: 'Only Booked sessions can be cancelled.',
      refundAmount: 0,
      refundPercent: 0,
      isWithinTwoHours: false,
    };
  }

  const timeUntilStart = booking.startTime - now;
  if (timeUntilStart <= 0) {
    return {
      canCancel: false,
      reason: 'This session has already started and cannot be cancelled.',
      refundAmount: 0,
      refundPercent: 0,
      isWithinTwoHours: true,
    };
  }

  if (timeUntilStart >= TWO_HOURS_MS) {
    return {
      canCancel: true,
      refundAmount: booking.cost,
      refundPercent: 100,
      isWithinTwoHours: false,
    };
  }

  return {
    canCancel: true,
    refundAmount: Math.floor(booking.cost * 0.5),
    refundPercent: 50,
    isWithinTwoHours: true,
  };
}

/**
 * Checks if an offer has zero bookable future slots remaining.
 */
export function isOfferFullyBooked(offer: Offer, now: number = Date.now()): boolean {
  return getOpenSlotCount(offer, now) === 0;
}

/**
 * Resolves the human-readable offer title associated with a ledger entry.
 */
export function getOfferTitleForLedgerEntry(
  data: GyaanXData,
  entry: LedgerEntry,
): string {
  const booking = data.bookings.find((b) => b.bookingId === entry.bookingId);
  if (booking) {
    const offer = getOfferById(data, booking.offerId);
    if (offer) return offer.title;
  }
  const quoted = entry.description.match(/"([^"]+)"/);
  return quoted ? quoted[1] : entry.description;
}

/**
 * Escapes a single CSV field according to RFC 4180.
 */
function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates an RFC-4180 CSV string of a member's ledger entries (newest first).
 */
export function buildLedgerCsv(data: GyaanXData, memberId: string): string {
  const rows = getMemberLedger(data, memberId);
  const header = ['Date', 'Type', 'Amount', 'Booking ID', 'Offer Title'];
  const lines = [header.join(',')];

  for (const entry of rows) {
    const formattedDate = new Date(entry.date).toISOString();
    const formattedAmount = entry.amount > 0 ? `+${entry.amount}` : String(entry.amount);
    const offerTitle = getOfferTitleForLedgerEntry(data, entry);
    lines.push(
      [
        escapeCsvField(formattedDate),
        escapeCsvField(entry.type),
        escapeCsvField(formattedAmount),
        escapeCsvField(entry.bookingId),
        escapeCsvField(offerTitle),
      ].join(','),
    );
  }

  return lines.join('\r\n');
}

/**
 * Generates deterministic, self-consistent seed data anchored to `now` (Date.now()).
 * - 5 fictional members (Aarav, Priya, Rohan, Sneha, Kabir), each owning 2-3 offers
 * - 14 offers across all 6 categories (Programming, Design, Music, Languages, Maths, Productivity)
 * - Upcoming slots distributed across the next 7 days relative to Date.now()
 * - 1 fully booked offer (Figma Auto-Layout & Component Systems) with matching Bookings & Ledger entries
 * - Test scenarios: ~1h booked, 5+h booked, past-start booked ready to complete, completed unrated,
 *   member with 3 active bookings, and overlapping slots across offers
 */
export function createSeedData(now: number = Date.now()): GyaanXData {
  const members: Member[] = SEED_MEMBERS.map((m) => ({ ...m }));

  const makeSlot = (
    id: string,
    hoursFromNow: number,
    bookedBy: string | null = null,
    halfHour = false,
  ): Slot => ({
    id,
    startTime: offsetTimestamp(now, hoursFromNow, halfHour),
    bookedBy,
  });

  const offers: Offer[] = [
    // Programming (3 offers)
    {
      id: 'off_01',
      title: 'TypeScript & React State Architecture',
      mentorId: 'mem_aarav',
      category: 'Programming',
      level: 'Intermediate',
      duration: 60,
      cost: 3,
      ratings: [
        { sessionId: 'BK-100101', value: 5 },
        { sessionId: 'SEED-RAT-01', value: 4 },
      ],
      slots: [
        makeSlot('slot_01_past', -48, 'mem_kabir'),
        {
          id: 'slot_01_ready_complete',
          startTime: now - 2 * HOUR_MS,
          bookedBy: 'mem_rohan',
        },
        makeSlot('slot_01_1', 6, null),
        makeSlot('slot_01_2', 52, null),
        makeSlot('slot_01_3', 124, null),
      ],
    },
    {
      id: 'off_02',
      title: 'Python Data Structures & Interview Drills',
      mentorId: 'mem_priya',
      category: 'Programming',
      level: 'Beginner',
      duration: 60,
      cost: 2,
      ratings: [
        { sessionId: 'SEED-RAT-02', value: 4 },
        { sessionId: 'SEED-RAT-03', value: 5 },
      ],
      slots: [
        makeSlot('slot_02_past', -18, null),
        makeSlot('slot_02_1', 10, null, true),
        makeSlot('slot_02_2', 74, null),
        makeSlot('slot_02_3', 146, null),
      ],
    },
    {
      id: 'off_03',
      title: 'Git Rebasing & Clean Pull Request Clinics',
      mentorId: 'mem_kabir',
      category: 'Programming',
      level: 'Advanced',
      duration: 30,
      cost: 2,
      ratings: [],
      slots: [
        makeSlot('slot_03_1', 16, null),
        makeSlot('slot_03_2', 64, null, true),
        makeSlot('slot_03_3', 136, null),
      ],
    },

    // Design (2 offers — includes 1 FULLY BOOKED offer)
    {
      id: 'off_04',
      title: 'Figma Auto-Layout & Component Systems',
      mentorId: 'mem_priya',
      category: 'Design',
      level: 'Intermediate',
      duration: 60,
      cost: 3,
      ratings: [
        { sessionId: 'SEED-RAT-04', value: 5 },
        { sessionId: 'SEED-RAT-05', value: 4 },
        { sessionId: 'SEED-RAT-06', value: 5 },
      ],
      slots: [
        makeSlot('slot_04_1', 26, 'mem_aarav'),
        makeSlot('slot_04_2', 78, 'mem_rohan'),
        makeSlot('slot_04_3', 130, 'mem_sneha'),
      ],
    },
    {
      id: 'off_05',
      title: 'Editorial Typography & Grid Fundamentals',
      mentorId: 'mem_sneha',
      category: 'Design',
      level: 'Beginner',
      duration: 30,
      cost: 1,
      ratings: [],
      slots: [
        makeSlot('slot_05_past', -6, null),
        makeSlot('slot_05_1', 18, 'mem_rohan'),
        makeSlot('slot_05_2', 88, null, true),
        makeSlot('slot_05_3', 150, null),
      ],
    },

    // Music (2 offers)
    {
      id: 'off_06',
      title: 'Acoustic Guitar Fingerpicking Essentials',
      mentorId: 'mem_rohan',
      category: 'Music',
      level: 'Beginner',
      duration: 30,
      cost: 2,
      ratings: [],
      slots: [
        makeSlot('slot_06_past', -24, 'mem_aarav'),
        makeSlot('slot_06_1', 14, null),
        makeSlot('slot_06_2', 62, null),
        makeSlot('slot_06_3', 118, null, true),
      ],
    },
    {
      id: 'off_07',
      title: 'Chord Voicings & Ear Training for Songwriters',
      mentorId: 'mem_kabir',
      category: 'Music',
      level: 'Intermediate',
      duration: 60,
      cost: 3,
      ratings: [{ sessionId: 'SEED-RAT-07', value: 4 }],
      slots: [
        {
          id: 'slot_07_soon',
          startTime: now + 65 * MINUTE_MS,
          bookedBy: 'mem_aarav',
        },
        makeSlot('slot_07_1', 30, null),
        makeSlot('slot_07_2', 94, null),
        makeSlot('slot_07_3', 154, null),
      ],
    },

    // Languages (2 offers)
    {
      id: 'off_08',
      title: 'Conversational Hindi for Everyday Fluency',
      mentorId: 'mem_sneha',
      category: 'Languages',
      level: 'Beginner',
      duration: 30,
      cost: 1,
      ratings: [],
      slots: [
        makeSlot('slot_08_1', 14, null),
        makeSlot('slot_08_2', 56, null),
        makeSlot('slot_08_3', 112, null),
      ],
    },
    {
      id: 'off_09',
      title: 'Technical Writing & Presentation Clarity',
      mentorId: 'mem_aarav',
      category: 'Languages',
      level: 'Advanced',
      duration: 60,
      cost: 3,
      ratings: [],
      slots: [
        makeSlot('slot_09_past', -30, null),
        makeSlot('slot_09_1', 34, null),
        makeSlot('slot_09_2', 102, null),
      ],
    },

    // Maths (3 offers)
    {
      id: 'off_10',
      title: 'Linear Algebra Intuition & Matrix Proofs',
      mentorId: 'mem_kabir',
      category: 'Maths',
      level: 'Intermediate',
      duration: 60,
      cost: 4,
      ratings: [
        { sessionId: 'BK-101001', value: 5 },
        { sessionId: 'SEED-RAT-08', value: 4 },
      ],
      slots: [
        makeSlot('slot_10_past', -72, 'mem_sneha'),
        makeSlot('slot_10_1', 20, null),
        makeSlot('slot_10_2', 82, null),
        makeSlot('slot_10_3', 142, null),
      ],
    },
    {
      id: 'off_11',
      title: 'Probability & Bayesian Reasoning Workshop',
      mentorId: 'mem_priya',
      category: 'Maths',
      level: 'Advanced',
      duration: 60,
      cost: 5,
      ratings: [{ sessionId: 'SEED-RAT-09', value: 5 }],
      slots: [
        makeSlot('slot_11_1', 42, null),
        makeSlot('slot_11_2', 114, null),
      ],
    },
    {
      id: 'off_12',
      title: 'Calculus Problem Lab: Integrals & Series',
      mentorId: 'mem_rohan',
      category: 'Maths',
      level: 'Beginner',
      duration: 30,
      cost: 2,
      ratings: [],
      slots: [
        makeSlot('slot_12_1', 12, null),
        makeSlot('slot_12_2', 70, null, true),
        makeSlot('slot_12_3', 138, null),
      ],
    },

    // Productivity (2 offers)
    {
      id: 'off_13',
      title: 'Deep Work Routines & Weekly Time-Blocking',
      mentorId: 'mem_sneha',
      category: 'Productivity',
      level: 'Beginner',
      duration: 30,
      cost: 1,
      ratings: [
        { sessionId: 'SEED-RAT-10', value: 3 },
        { sessionId: 'SEED-RAT-11', value: 4 },
      ],
      slots: [
        makeSlot('slot_13_past', -4, null),
        makeSlot('slot_13_1', 26, null, true),
        makeSlot('slot_13_2', 92, null),
        makeSlot('slot_13_3', 160, null),
      ],
    },
    {
      id: 'off_14',
      title: 'Structured Study Systems & Note Architecture',
      mentorId: 'mem_rohan',
      category: 'Productivity',
      level: 'Intermediate',
      duration: 60,
      cost: 2,
      ratings: [],
      slots: [
        makeSlot('slot_14_1', 38, null),
        makeSlot('slot_14_2', 98, null),
        makeSlot('slot_14_3', 158, null),
      ],
    },
  ];

  const findSlot = (offerId: string, slotId: string): { offer: Offer; slot: Slot } => {
    const offer = offers.find((o) => o.id === offerId)!;
    const slot = offer.slots.find((s) => s.id === slotId)!;
    return { offer, slot };
  };

  const bookings: Booking[] = [];
  const ledger: LedgerEntry[] = [];

  const registerSeededBooking = (params: {
    bookingId: string;
    offerId: string;
    slotId: string;
    learnerId: string;
    status: BookingStatus;
    rated: boolean;
    bookedAtOffsetHours: number;
  }) => {
    const { offer, slot } = findSlot(params.offerId, params.slotId);
    const endTime = slot.startTime + offer.duration * MINUTE_MS;
    const bookedAt = Math.min(now - 5 * MINUTE_MS, offsetTimestamp(now, params.bookedAtOffsetHours));

    bookings.push({
      bookingId: params.bookingId,
      offerId: offer.id,
      slotId: slot.id,
      learnerId: params.learnerId,
      mentorId: offer.mentorId,
      startTime: slot.startTime,
      endTime,
      cost: offer.cost,
      status: params.status,
      rated: params.rated,
    });

    ledger.push({
      id: `led_${params.bookingId}_book`,
      memberId: params.learnerId,
      type: 'booking',
      amount: -offer.cost,
      date: bookedAt,
      bookingId: params.bookingId,
      description: `Booked "${offer.title}"`,
    });

    if (params.status === 'Completed') {
      ledger.push({
        id: `led_${params.bookingId}_earn`,
        memberId: offer.mentorId,
        type: 'earning',
        amount: offer.cost,
        date: endTime,
        bookingId: params.bookingId,
        description: `Completed mentoring "${offer.title}"`,
      });
    } else if (params.status === 'Cancelled') {
      const refundedAt = Math.min(now - 2 * MINUTE_MS, bookedAt + 2 * HOUR_MS);
      ledger.push({
        id: `led_${params.bookingId}_refund`,
        memberId: params.learnerId,
        type: 'refund',
        amount: offer.cost,
        date: refundedAt,
        bookingId: params.bookingId,
        description: `Refund for cancelled "${offer.title}"`,
      });
    }
  };

  // Upcoming bookings for the fully booked offer (off_04 — starts in 5+ hours)
  registerSeededBooking({
    bookingId: 'BK-100401',
    offerId: 'off_04',
    slotId: 'slot_04_1',
    learnerId: 'mem_aarav',
    status: 'Booked',
    rated: false,
    bookedAtOffsetHours: -5,
  });
  registerSeededBooking({
    bookingId: 'BK-100402',
    offerId: 'off_04',
    slotId: 'slot_04_2',
    learnerId: 'mem_rohan',
    status: 'Booked',
    rated: false,
    bookedAtOffsetHours: -4,
  });
  registerSeededBooking({
    bookingId: 'BK-100403',
    offerId: 'off_04',
    slotId: 'slot_04_3',
    learnerId: 'mem_sneha',
    status: 'Booked',
    rated: false,
    bookedAtOffsetHours: -2,
  });

  // Booked session starting in ~1 hour (Aarav -> tests 50% Math.floor refund)
  registerSeededBooking({
    bookingId: 'BK-100701',
    offerId: 'off_07',
    slotId: 'slot_07_soon',
    learnerId: 'mem_aarav',
    status: 'Booked',
    rated: false,
    bookedAtOffsetHours: -3,
  });

  // Booked session whose start time has already passed (Mentor: Aarav, Learner: Rohan -> ready to Mark as Completed)
  registerSeededBooking({
    bookingId: 'BK-100102',
    offerId: 'off_01',
    slotId: 'slot_01_ready_complete',
    learnerId: 'mem_rohan',
    status: 'Booked',
    rated: false,
    bookedAtOffsetHours: -14,
  });

  // Rohan's 3rd active Booked session (Rohan holds exactly 3 active bookings: BK-100402, BK-100102, BK-100501)
  registerSeededBooking({
    bookingId: 'BK-100501',
    offerId: 'off_05',
    slotId: 'slot_05_1',
    learnerId: 'mem_rohan',
    status: 'Booked',
    rated: false,
    bookedAtOffsetHours: -6,
  });

  // Completed past sessions (including BK-100601 unrated for Aarav)
  registerSeededBooking({
    bookingId: 'BK-100101',
    offerId: 'off_01',
    slotId: 'slot_01_past',
    learnerId: 'mem_kabir',
    status: 'Completed',
    rated: true,
    bookedAtOffsetHours: -60,
  });
  registerSeededBooking({
    bookingId: 'BK-100601',
    offerId: 'off_06',
    slotId: 'slot_06_past',
    learnerId: 'mem_aarav',
    status: 'Completed',
    rated: false,
    bookedAtOffsetHours: -36,
  });
  registerSeededBooking({
    bookingId: 'BK-101001',
    offerId: 'off_10',
    slotId: 'slot_10_past',
    learnerId: 'mem_sneha',
    status: 'Completed',
    rated: true,
    bookedAtOffsetHours: -84,
  });

  // Seed one cancelled booking with matching refund ledger entry (slot remains open)
  registerSeededBooking({
    bookingId: 'BK-100201',
    offerId: 'off_02',
    slotId: 'slot_02_1',
    learnerId: 'mem_kabir',
    status: 'Cancelled',
    rated: false,
    bookedAtOffsetHours: -10,
  });

  return {
    members,
    offers,
    bookings,
    ledger,
    seededAt: now,
  };
}

/**
 * Thoroughly validates that a parsed object conforms to the GyaanXData schema.
 * Rejects stale, partial, or corrupted structures so old keys or bad data never crash the app.
 */
function isValidGyaanXData(value: unknown): value is GyaanXData {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (
    !Array.isArray(record.members) ||
    record.members.length === 0 ||
    !Array.isArray(record.offers) ||
    !Array.isArray(record.bookings) ||
    !Array.isArray(record.ledger) ||
    typeof record.seededAt !== 'number'
  ) {
    return false;
  }

  const membersValid = record.members.every(
    (m) =>
      m &&
      typeof m === 'object' &&
      typeof (m as Record<string, unknown>).id === 'string' &&
      typeof (m as Record<string, unknown>).name === 'string',
  );
  const offersValid = record.offers.every(
    (o) =>
      o &&
      typeof o === 'object' &&
      typeof (o as Record<string, unknown>).id === 'string' &&
      typeof (o as Record<string, unknown>).title === 'string' &&
      Array.isArray((o as Record<string, unknown>).slots) &&
      Array.isArray((o as Record<string, unknown>).ratings),
  );

  return membersValid && offersValid;
}

/**
 * Saves the complete GyaanX state to browser localStorage under `gyaanx_*`.
 */
export function saveData(data: GyaanXData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Failed to save GyaanX data to localStorage:', error);
  }
}

/**
 * Loads GyaanX state strictly from `gyaanx_data_v1`.
 * Ignores any legacy keys and safely seeds fresh data if missing or invalid.
 */
export function loadData(): GyaanXData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidGyaanXData(parsed)) {
        return parsed;
      }
    }
  } catch (error) {
    console.error('Failed to read GyaanX data from localStorage:', error);
  }

  const seeded = createSeedData(Date.now());
  saveData(seeded);
  return seeded;
}

/**
 * Restores fresh seed data relative to current Date.now() and persists it.
 */
export function resetDemoData(): GyaanXData {
  const seeded = createSeedData(Date.now());
  saveData(seeded);
  saveActiveMemberId(seeded.members[0].id);
  return seeded;
}

/**
 * Loads the persisted active member ID strictly from `gyaanx_active_member_v1`,
 * falling back to the first member if missing or invalid.
 */
export function loadActiveMemberId(members: Member[]): string {
  try {
    const storedId = window.localStorage.getItem(ACTIVE_MEMBER_KEY);
    if (storedId && members.some((m) => m.id === storedId)) {
      return storedId;
    }
  } catch {
    // Ignore storage read errors and fall back to first member
  }
  return members[0]?.id ?? 'mem_aarav';
}

/**
 * Persists the currently selected member ID to localStorage under `gyaanx_active_member_v1`.
 */
export function saveActiveMemberId(memberId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_MEMBER_KEY, memberId);
  } catch {
    // Ignore storage write errors
  }
}

/* -------------------------------------------------------------------------- */
/* Transactional Methods                                                      */
/* All booking, cancellation, completion, rating, and offer mutations execute */
/* exclusively inside this module so wallet balances and ledger never diverge.*/
/* -------------------------------------------------------------------------- */

/**
 * Books a single slot for a learner.
 * Validates strictly in the required order:
 *  1. Learner is the mentor of this offer
 *  2. Slot is already taken
 *  3. Slot start time is in the past
 *  4. Learner already has 3 active bookings (status === 'Booked')
 *  5. Learner has another Booked session that overlaps in time
 *  6. Learner does not have enough derived credits
 */
export function bookSlot(
  learnerId: string,
  offerId: string,
  slotId: string,
  now: number = Date.now(),
): BookSlotResult {
  const data = loadData();

  const learner = getMemberById(data, learnerId);
  if (!learner) {
    return { ok: false, error: 'Selected member could not be found.' };
  }

  const offer = getOfferById(data, offerId);
  if (!offer) {
    return { ok: false, error: 'This skill offer could not be found.' };
  }

  const slot = offer.slots.find((item) => item.id === slotId);
  if (!slot) {
    return { ok: false, error: 'Selected time slot could not be found.' };
  }

  // 1. Learner is the mentor of this offer
  if (offer.mentorId === learnerId) {
    return { ok: false, error: 'You cannot book your own offer.' };
  }

  // 2. Slot is already taken
  if (slot.bookedBy !== null) {
    return { ok: false, error: 'This slot is no longer available.' };
  }

  // 3. Slot start time is in the past
  if (slot.startTime <= now) {
    return { ok: false, error: 'This slot is in the past.' };
  }

  // 4. Learner already has 3 active bookings (status Booked)
  const activeLearnerBookings = data.bookings.filter(
    (booking) => booking.learnerId === learnerId && booking.status === 'Booked',
  );
  if (activeLearnerBookings.length >= MAX_ACTIVE_BOOKINGS) {
    return {
      ok: false,
      error: 'Booking limit reached: you can have at most 3 active bookings.',
    };
  }

  // 5. Learner has another Booked session that overlaps in time
  const newStart = slot.startTime;
  const newEnd = slot.startTime + offer.duration * MINUTE_MS;
  const hasOverlap = activeLearnerBookings.some(
    (existing) => newStart < existing.endTime && newEnd > existing.startTime,
  );
  if (hasOverlap) {
    return {
      ok: false,
      error: 'This overlaps with another session you have booked.',
    };
  }

  // 6. Not enough credits (computed live from ledger, never stored)
  const currentBalance = getMemberBalance(data, learnerId);
  if (currentBalance < offer.cost) {
    return {
      ok: false,
      error: `Not enough credits. You need ${offer.cost}, you have ${currentBalance}.`,
    };
  }

  const bookingId = generateBookingId(data.bookings);

  const newBooking: Booking = {
    bookingId,
    offerId: offer.id,
    slotId: slot.id,
    learnerId,
    mentorId: offer.mentorId,
    startTime: newStart,
    endTime: newEnd,
    cost: offer.cost,
    status: 'Booked',
    rated: false,
  };

  const newLedgerEntry: LedgerEntry = {
    id: `led_${bookingId}_book`,
    memberId: learnerId,
    type: 'booking',
    amount: -offer.cost,
    date: now,
    bookingId,
    description: `Booked "${offer.title}"`,
  };

  const updatedOffers: Offer[] = data.offers.map((item) => {
    if (item.id !== offer.id) return item;
    return {
      ...item,
      slots: item.slots.map((s) =>
        s.id === slot.id ? { ...s, bookedBy: learnerId } : s,
      ),
    };
  });

  const updatedData: GyaanXData = {
    ...data,
    offers: updatedOffers,
    bookings: [...data.bookings, newBooking],
    ledger: [...data.ledger, newLedgerEntry],
  };

  saveData(updatedData);

  const newBalance = getMemberBalance(updatedData, learnerId);

  return {
    ok: true,
    data: updatedData,
    booking: newBooking,
    newBalance,
    offerTitle: offer.title,
    message: `Booked "${offer.title}" (${bookingId}). New balance: ${newBalance} credits.`,
  };
}

/**
 * Cancels a Booked session using the real current time (Date.now()).
 * - Only allowed when status === 'Booked'.
 * - Blocks sessions that have already started with:
 *   "This session has already started and cannot be cancelled."
 * - >= 2 hours before startTime: 100% refund.
 * - < 2 hours before startTime (and not yet started): 50% refund rounded down via Math.floor.
 */
export function cancelBooking(
  bookingId: string,
  now: number = Date.now(),
): CancelBookingResult {
  const data = loadData();

  const booking = data.bookings.find((item) => item.bookingId === bookingId);
  if (!booking) {
    return { ok: false, error: 'Booking could not be found.' };
  }

  const preview = getCancelRefundPreview(booking, now);
  if (!preview.canCancel) {
    return {
      ok: false,
      error: preview.reason ?? 'Only Booked sessions can be cancelled.',
    };
  }

  const offer = getOfferById(data, booking.offerId);
  const offerTitle = offer?.title ?? 'Skill session';

  const updatedBooking: Booking = {
    ...booking,
    status: 'Cancelled',
  };

  const updatedBookings = data.bookings.map((item) =>
    item.bookingId === bookingId ? updatedBooking : item,
  );

  const updatedOffers = data.offers.map((item) => {
    if (item.id !== booking.offerId) return item;
    return {
      ...item,
      slots: item.slots.map((slot) =>
        slot.id === booking.slotId ? { ...slot, bookedBy: null } : slot,
      ),
    };
  });

  const refundLedgerEntry: LedgerEntry = {
    id: `led_${booking.bookingId}_refund_${now}`,
    memberId: booking.learnerId,
    type: 'refund',
    amount: preview.refundAmount,
    date: now,
    bookingId: booking.bookingId,
    description: `Refund (${preview.refundPercent}%) for cancelled "${offerTitle}"`,
  };

  const updatedData: GyaanXData = {
    ...data,
    offers: updatedOffers,
    bookings: updatedBookings,
    ledger: [...data.ledger, refundLedgerEntry],
  };

  saveData(updatedData);

  const newBalance = getMemberBalance(updatedData, booking.learnerId);
  const creditWord = preview.refundAmount === 1 ? 'credit' : 'credits';
  const message = `Cancelled. ${preview.refundAmount} ${creditWord} refunded (${preview.refundPercent}%).`;

  return {
    ok: true,
    data: updatedData,
    booking: updatedBooking,
    refundAmount: preview.refundAmount,
    refundPercent: preview.refundPercent,
    newBalance,
    message,
  };
}

/**
 * Creates a new skill offer owned by `mentorId`.
 */
export function createOffer(
  mentorId: string,
  input: CreateOfferInput,
  now: number = Date.now(),
): CreateOfferResult {
  const data = loadData();
  const mentor = getMemberById(data, mentorId);
  if (!mentor) {
    return { ok: false, error: 'Selected mentor could not be found.' };
  }

  const fieldErrors: CreateOfferValidationErrors = {};
  const trimmedTitle = input.title.trim();

  if (!trimmedTitle) {
    fieldErrors.title = 'Please enter an offer title.';
  }

  if (!OFFER_CATEGORIES.includes(input.category as OfferCategory)) {
    fieldErrors.category = 'Please select a category.';
  }

  const validLevels: readonly SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced'];
  if (!validLevels.includes(input.level as SkillLevel)) {
    fieldErrors.level = 'Please select a skill level.';
  }

  if (input.duration !== 30 && input.duration !== 60) {
    fieldErrors.duration = 'Duration must be 30 or 60 minutes.';
  }

  if (
    typeof input.cost !== 'number' ||
    Number.isNaN(input.cost) ||
    !Number.isInteger(input.cost) ||
    input.cost < 1 ||
    input.cost > 5
  ) {
    fieldErrors.cost = 'Credit cost must be a whole number between 1 and 5.';
  }

  if (!Array.isArray(input.slotTimestamps) || input.slotTimestamps.length === 0) {
    fieldErrors.slots = 'Please add at least one time slot.';
  } else {
    const hasInvalid = input.slotTimestamps.some(
      (ts) => typeof ts !== 'number' || !Number.isFinite(ts),
    );
    if (hasInvalid) {
      fieldErrors.slots = 'Every time slot must have a valid date and time.';
    } else if (input.slotTimestamps.some((ts) => ts <= now)) {
      fieldErrors.slots = 'Time slots cannot be in the past.';
    } else {
      const uniqueSet = new Set(input.slotTimestamps);
      if (uniqueSet.size !== input.slotTimestamps.length) {
        fieldErrors.slots = 'Duplicate time slots are not allowed.';
      }
    }
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return {
      ok: false,
      error: firstError,
      fieldErrors,
    };
  }

  const offerId = `off_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const sortedTimestamps = [...input.slotTimestamps].sort((a, b) => a - b);
  const slots: Slot[] = sortedTimestamps.map((startTime, index) => ({
    id: `slot_${offerId}_${index + 1}`,
    startTime,
    bookedBy: null,
  }));

  const newOffer: Offer = {
    id: offerId,
    title: trimmedTitle,
    mentorId,
    category: input.category as OfferCategory,
    level: input.level as SkillLevel,
    duration: input.duration as SessionDuration,
    cost: input.cost as SessionCost,
    ratings: [],
    slots,
  };

  const updatedData: GyaanXData = {
    ...data,
    offers: [newOffer, ...data.offers],
  };

  saveData(updatedData);

  return {
    ok: true,
    data: updatedData,
    offer: newOffer,
    message: `Published "${newOffer.title}" on SkillSwap with ${slots.length} ${slots.length === 1 ? 'slot' : 'slots'}.`,
  };
}

/**
 * Completes a Booked session and credits the mentor's wallet.
 */
export function completeBooking(
  bookingId: string,
  now: number = Date.now(),
): CompleteBookingResult {
  const data = loadData();
  const booking = data.bookings.find((item) => item.bookingId === bookingId);

  if (!booking) {
    return { ok: false, error: 'Booking could not be found.' };
  }

  if (booking.status === 'Cancelled') {
    return {
      ok: false,
      error: 'Cancelled sessions can never be marked as completed.',
    };
  }

  if (booking.status === 'Completed') {
    return {
      ok: false,
      error: 'This session has already been completed.',
    };
  }

  if (now <= booking.startTime) {
    return {
      ok: false,
      error: 'You can complete this session only after it starts.',
    };
  }

  const offer = getOfferById(data, booking.offerId);
  const offerTitle = offer?.title ?? 'Skill session';

  const updatedBooking: Booking = {
    ...booking,
    status: 'Completed',
  };

  const updatedBookings = data.bookings.map((item) =>
    item.bookingId === bookingId ? updatedBooking : item,
  );

  const earningLedgerEntry: LedgerEntry = {
    id: `led_${booking.bookingId}_earn_${now}`,
    memberId: booking.mentorId,
    type: 'earning',
    amount: booking.cost,
    date: now,
    bookingId: booking.bookingId,
    description: `Completed mentoring "${offerTitle}"`,
  };

  const updatedData: GyaanXData = {
    ...data,
    bookings: updatedBookings,
    ledger: [...data.ledger, earningLedgerEntry],
  };

  saveData(updatedData);

  const mentorNewBalance = getMemberBalance(updatedData, booking.mentorId);
  const creditWord = booking.cost === 1 ? 'credit' : 'credits';

  return {
    ok: true,
    data: updatedData,
    booking: updatedBooking,
    mentorNewBalance,
    message: `Session completed! +${booking.cost} ${creditWord} earned for "${offerTitle}".`,
  };
}

export function completeSession(
  bookingId: string,
  _mentorId?: string,
): CompleteBookingResult {
  return completeBooking(bookingId, Date.now());
}

/**
 * Computes a live peer mentor leaderboard strictly from offers, bookings, and ledger entries.
 */
export function getMentorLeaderboard(data: GyaanXData): MentorLeaderboardRow[] {
  return data.members
    .map((member) => {
      const mentorOffers = data.offers.filter((offer) => offer.mentorId === member.id);
      const completedSessions = data.bookings.filter(
        (booking) => booking.mentorId === member.id && booking.status === 'Completed',
      ).length;
      const creditsEarned = data.ledger
        .filter((entry) => entry.memberId === member.id && entry.type === 'earning')
        .reduce((sum, entry) => sum + entry.amount, 0);
      const allRatings = mentorOffers.flatMap((offer) => offer.ratings);
      const averageRating =
        allRatings.length > 0
          ? Math.round(
              (allRatings.reduce((sum, r) => sum + r.value, 0) / allRatings.length) * 10,
            ) / 10
          : null;

      return {
        mentorId: member.id,
        mentorName: member.name,
        offersCount: mentorOffers.length,
        completedSessions,
        creditsEarned,
        averageRating,
        ratingCount: allRatings.length,
      };
    })
    .sort((a, b) => {
      if (b.creditsEarned !== a.creditsEarned) return b.creditsEarned - a.creditsEarned;
      if (b.completedSessions !== a.completedSessions) {
        return b.completedSessions - a.completedSessions;
      }
      return (b.averageRating ?? -1) - (a.averageRating ?? -1);
    });
}

/**
 * Submits a 1–5 star rating for a Completed booking.
 */
export function rateBooking(
  bookingId: string,
  value: number,
): RateBookingResult {
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    return {
      ok: false,
      error: 'Rating must be a whole number from 1 to 5.',
    };
  }

  const data = loadData();
  const booking = data.bookings.find((item) => item.bookingId === bookingId);
  if (!booking) {
    return { ok: false, error: 'Booking could not be found.' };
  }

  if (booking.status !== 'Completed') {
    return {
      ok: false,
      error: 'Only Completed sessions can be rated.',
    };
  }

  const offer = getOfferById(data, booking.offerId);
  if (!offer) {
    return { ok: false, error: 'Associated skill offer could not be found.' };
  }

  const alreadyRatedOnOffer = offer.ratings.some(
    (entry) => entry.sessionId === booking.bookingId,
  );
  if (booking.rated || alreadyRatedOnOffer) {
    return {
      ok: false,
      error: 'You have already rated this session.',
    };
  }

  const updatedBooking: Booking = {
    ...booking,
    rated: true,
  };

  const updatedBookings = data.bookings.map((item) =>
    item.bookingId === bookingId ? updatedBooking : item,
  );

  let updatedOfferRef: Offer = offer;
  const updatedOffers = data.offers.map((item) => {
    if (item.id !== offer.id) return item;
    updatedOfferRef = {
      ...item,
      ratings: [...item.ratings, { sessionId: booking.bookingId, value }],
    };
    return updatedOfferRef;
  });

  const updatedData: GyaanXData = {
    ...data,
    offers: updatedOffers,
    bookings: updatedBookings,
  };

  saveData(updatedData);

  const averageRating = getOfferAverageRating(updatedOfferRef);

  return {
    ok: true,
    data: updatedData,
    booking: updatedBooking,
    averageRating,
    message: `Thank you! Rated "${offer.title}" ${value}/5.`,
  };
}

export function rateSession(
  bookingId: string,
  _learnerId: string,
  ratingValue: number,
): RateBookingResult {
  return rateBooking(bookingId, ratingValue);
}

export const gyaanxService = {
  STORAGE_KEY,
  ACTIVE_MEMBER_KEY,
  INITIAL_CREDITS,
  MAX_ACTIVE_BOOKINGS,
  BOOKING_WINDOW_DAYS,
  OFFER_CATEGORIES,
  SEED_MEMBERS,
  createSeedData,
  loadData,
  saveData,
  resetDemoData,
  loadActiveMemberId,
  saveActiveMemberId,
  getMemberBalance,
  getMemberLedger,
  getMemberById,
  getOfferById,
  getOpenSlots,
  getOpenSlotCount,
  getOfferModalSlots,
  getActiveBookingCount,
  getOfferAverageRating,
  getBookingRatingValue,
  getCancelRefundPreview,
  getMentorLeaderboard,
  isOfferFullyBooked,
  getOfferTitleForLedgerEntry,
  buildLedgerCsv,
  generateBookingId,
  createOffer,
  bookSlot,
  cancelBooking,
  completeBooking,
  completeSession,
  rateBooking,
  rateSession,
};

export default gyaanxService;
