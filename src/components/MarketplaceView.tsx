import { useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import {
  OFFER_CATEGORIES,
  getMemberBalance,
  getMemberById,
  getOfferAverageRating,
  getOpenSlots,
  type GyaanXData,
  type Member,
  type Offer,
  type OfferCategory,
  type SkillLevel,
} from '../services/gyaanxService';
import {
  APP_NAME,
  APP_TAGLINE,
  MARKETPLACE_SUBLINE,
  type TabId,
} from '../types/navigation';
import { BookingModal } from './BookingModal';

type CategoryFilter = 'all' | OfferCategory;
type LevelFilter = 'all' | SkillLevel;
type SortOption = 'default' | 'cost-asc' | 'cost-desc' | 'rating-desc';

const SKILL_LEVELS: readonly SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced'] as const;

interface MarketplaceViewProps {
  data: GyaanXData;
  activeMember: Member;
  onDataChange: (nextData: GyaanXData) => void;
  onNavigateTab: (tab: TabId) => void;
}

interface EnrichedOffer {
  offer: Offer;
  mentorName: string;
  avgRating: number | null;
  openSlotCount: number;
  isOwnOffer: boolean;
  isFullyBooked: boolean;
}

export function MarketplaceView({
  data,
  activeMember,
  onDataChange,
  onNavigateTab,
}: MarketplaceViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [sortOption, setSortOption] = useState<SortOption>('default');
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);

  const activeMemberBalance = useMemo(
    () => getMemberBalance(data, activeMember.id),
    [data, activeMember.id],
  );

  const now = Date.now();

  const enrichedOffers = useMemo<EnrichedOffer[]>(() => {
    return data.offers.map((offer) => {
      const mentor = getMemberById(data, offer.mentorId);
      const openSlots = getOpenSlots(offer, now);
      return {
        offer,
        mentorName: mentor?.name ?? 'Unknown mentor',
        avgRating: getOfferAverageRating(offer),
        openSlotCount: openSlots.length,
        isOwnOffer: offer.mentorId === activeMember.id,
        isFullyBooked: openSlots.length === 0,
      };
    });
  }, [data, activeMember.id, now]);

  const filteredOffers = useMemo<EnrichedOffer[]>(() => {
    const query = searchQuery.trim().toLowerCase();

    const matching = enrichedOffers.filter((item) => {
      if (categoryFilter !== 'all' && item.offer.category !== categoryFilter) {
        return false;
      }
      if (levelFilter !== 'all' && item.offer.level !== levelFilter) {
        return false;
      }
      if (query.length > 0) {
        const matchesTitle = item.offer.title.toLowerCase().includes(query);
        const matchesMentor = item.mentorName.toLowerCase().includes(query);
        if (!matchesTitle && !matchesMentor) {
          return false;
        }
      }
      return true;
    });

    if (sortOption === 'default') {
      return matching;
    }

    return [...matching].sort((a, b) => {
      if (sortOption === 'cost-asc') {
        return a.offer.cost - b.offer.cost || a.offer.title.localeCompare(b.offer.title);
      }
      if (sortOption === 'cost-desc') {
        return b.offer.cost - a.offer.cost || a.offer.title.localeCompare(b.offer.title);
      }
      const ratingA = a.avgRating ?? -1;
      const ratingB = b.avgRating ?? -1;
      if (ratingB !== ratingA) {
        return ratingB - ratingA;
      }
      return (
        b.offer.ratings.length - a.offer.ratings.length ||
        a.offer.title.localeCompare(b.offer.title)
      );
    });
  }, [enrichedOffers, searchQuery, categoryFilter, levelFilter, sortOption]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'all' ||
    levelFilter !== 'all' ||
    sortOption !== 'default';

  const handleClearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setLevelFilter('all');
    setSortOption('default');
  };

  const selectedOffer = useMemo(
    () => data.offers.find((offer) => offer.id === selectedOfferId) ?? null,
    [data.offers, selectedOfferId],
  );

  return (
    <div className="space-y-6">
      {/* Page Header / Hero */}
      <section className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{APP_NAME}</span>
            <span aria-hidden="true">·</span>
            <span>Marketplace</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            {APP_TAGLINE}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {MARKETPLACE_SUBLINE}
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <p className="text-xs text-slate-500">Browsing as</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            {activeMember.name}{' '}
            <span className="font-mono font-medium text-blue-700 tabular-nums">
              · {activeMemberBalance} credits
            </span>
          </p>
        </div>
      </section>

      {/* Search, Filter & Sort Toolbar */}
      <section
        aria-label="Filter and sort skill offers"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search Input */}
          <div className="md:col-span-5">
            <label htmlFor="marketplace-search" className="block text-xs font-medium text-slate-600">
              Search offers
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="marketplace-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by offer title or mentor name..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-400 focus:border-blue-700"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute top-1/2 right-2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-2">
            <label htmlFor="marketplace-category" className="block text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              id="marketplace-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 transition-colors hover:border-slate-400 focus:border-blue-700"
            >
              <option value="all">All categories</option>
              {OFFER_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          {/* Level Filter */}
          <div className="md:col-span-2">
            <label htmlFor="marketplace-level" className="block text-xs font-medium text-slate-600">
              Level
            </label>
            <select
              id="marketplace-level"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as LevelFilter)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 transition-colors hover:border-slate-400 focus:border-blue-700"
            >
              <option value="all">All levels</option>
              {SKILL_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Select */}
          <div className="md:col-span-3">
            <label htmlFor="marketplace-sort" className="block text-xs font-medium text-slate-600">
              Sort by
            </label>
            <select
              id="marketplace-sort"
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as SortOption)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 transition-colors hover:border-slate-400 focus:border-blue-700"
            >
              <option value="default">Default order</option>
              <option value="cost-asc">Credit cost: Low to High</option>
              <option value="cost-desc">Credit cost: High to Low</option>
              <option value="rating-desc">Rating: High to Low</option>
            </select>
          </div>
        </div>

        {/* Result Count & Quick Reset Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <p className="tabular-nums">
            Showing <span className="font-semibold text-slate-900">{filteredOffers.length}</span> of{' '}
            <span className="font-semibold text-slate-900">{data.offers.length}</span> skill offers
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="font-semibold text-blue-700 hover:text-blue-900 transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {/* Offer Grid or Empty State */}
      {filteredOffers.length === 0 ? (
        <section
          aria-live="polite"
          className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center"
        >
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-950">
            No matching {APP_NAME} offers
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            No offers matched your current search or filter combination. Try broadening the category, level, or search term.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 active:bg-blue-900"
            >
              Clear filters
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Skill offers"
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredOffers.map(
            ({
              offer,
              mentorName,
              avgRating,
              openSlotCount,
              isOwnOffer,
              isFullyBooked,
            }) => (
              <article
                key={offer.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-slate-300"
              >
                <div>
                  {/* Top Metadata Row (fixed min-height so cards stay aligned) */}
                  <div className="flex min-h-[1.375rem] items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{offer.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{offer.level}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{offer.duration} min</span>
                    </div>

                    {isFullyBooked && (
                      <span className="inline-flex shrink-0 items-center rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 whitespace-nowrap">
                        Fully Booked
                      </span>
                    )}
                  </div>

                  {/* Title (fixed 2-line min-height so Cost/Rating/Open slots align across cards) & Mentor */}
                  <h2 className="mt-3 min-h-[2.75rem] line-clamp-2 font-display text-base font-semibold leading-snug text-slate-950">
                    {offer.title}
                  </h2>
                  <p className="mt-1.5 min-h-[1.25rem] truncate text-sm text-slate-600">
                    Mentor: <span className="font-medium text-slate-900">{mentorName}</span>
                    {isOwnOffer && (
                      <span className="ml-1.5 text-xs font-medium text-blue-700">
                        · Your offer
                      </span>
                    )}
                  </p>

                  {/* Structured Key Metrics */}
                  <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-xs">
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
                            <span className="text-xs font-normal text-slate-500">
                              ({offer.ratings.length})
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">No ratings yet</span>
                        )}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-slate-500">Open slots</dt>
                      <dd
                        className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                          isFullyBooked ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {openSlotCount}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Card Action Footer */}
                <div className="mt-5 border-t border-slate-100 pt-4">
                  {isOwnOffer ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-10 flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-500 whitespace-nowrap"
                      >
                        <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Your offer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOfferId(offer.id)}
                        className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-slate-400 hover:bg-slate-50"
                      >
                        View Slots
                      </button>
                    </div>
                  ) : isFullyBooked ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-10 flex-1 cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-semibold text-slate-500 whitespace-nowrap"
                      >
                        Fully Booked
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOfferId(offer.id)}
                        className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-slate-400 hover:bg-slate-50"
                      >
                        View Slots
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedOfferId(offer.id)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-800 active:bg-blue-900"
                    >
                      <span>Book / View Slots</span>
                    </button>
                  )}
                </div>
              </article>
            ),
          )}
        </section>
      )}

      {/* Session Booking Modal */}
      {selectedOffer && (
        <BookingModal
          offer={selectedOffer}
          data={data}
          activeMember={activeMember}
          onDataChange={onDataChange}
          onNavigateTab={onNavigateTab}
          onClose={() => setSelectedOfferId(null)}
        />
      )}
    </div>
  );
}
