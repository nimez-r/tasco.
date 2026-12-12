import React, { useEffect, useState } from 'react';
import { LocateFixed, Search, SlidersHorizontal, X } from 'lucide-react';
import type { CategoryItem, PublicUser } from '../../shared/types.ts';
import { findNearestDistrict, SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { apiRequest, formatLkr } from '../lib/api.ts';
import { ProviderCard, type ProviderCardData } from './ProviderCard.tsx';

interface ExploreViewProps {
  categories: CategoryItem[];
  currentUser: PublicUser | null;
  initialQuery?: string;
  initialCategory?: string;
  initialSubcategory?: string;
  initialDistrict?: string;
  initialSort?: string;
  userCoords: { lat: number; lng: number } | null;
  onUpdateCoords: (coords: { lat: number; lng: number } | null) => void;
  onToggleFavorite: (providerId: string) => void;
  onViewProfile: (provider: ProviderCardData) => void;
  onRequestService: (provider: ProviderCardData) => void;
  onRecordSearch?: (q: string) => void;
}

export function ExploreView({
  categories,
  currentUser,
  initialQuery = '',
  initialCategory = '',
  initialSubcategory = '',
  initialDistrict = '',
  initialSort = 'recommended',
  userCoords,
  onUpdateCoords,
  onToggleFavorite,
  onViewProfile,
  onRequestService,
  onRecordSearch,
}: ExploreViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [subcategory, setSubcategory] = useState(initialSubcategory);
  const [district, setDistrict] = useState(initialDistrict);
  const [city, setCity] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState('0');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [minRating, setMinRating] = useState('0');
  const [sort, setSort] = useState(initialSort);

  const [providers, setProviders] = useState<ProviderCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [compareList, setCompareList] = useState<ProviderCardData[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const activeFilterCount =
    (city ? 1 : 0) +
    (maxDistanceKm !== '0' ? 1 : 0) +
    (minRating !== '0' ? 1 : 0) +
    (availableOnly ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  useEffect(() => {
    setQuery(initialQuery);
    setCategory(initialCategory);
    setSubcategory(initialSubcategory);
    setDistrict(initialDistrict);
    setSort(initialSort);
  }, [initialQuery, initialCategory, initialSubcategory, initialDistrict, initialSort]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('category', category);
    if (subcategory) params.set('subcategory', subcategory);
    if (district) params.set('district', district);
    if (city) params.set('city', city);
    if (availableOnly) params.set('availableOnly', 'true');
    if (verifiedOnly) params.set('verifiedOnly', 'true');
    if (Number(minRating) > 0) params.set('minRating', minRating);
    if (Number(maxDistanceKm) > 0) params.set('maxDistanceKm', maxDistanceKm);
    if (sort) params.set('sort', sort);
    if (userCoords) {
      params.set('lat', String(userCoords.lat));
      params.set('lng', String(userCoords.lng));
    }

    apiRequest<{ providers: ProviderCardData[] }>(`/api/providers?${params.toString()}`)
      .then((res) => {
        if (active) setProviders(res.providers);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, category, subcategory, district, city, availableOnly, verifiedOnly, minRating, maxDistanceKm, sort, userCoords]);

  const selectedCatObj = categories.find((c) => c.id === category);
  const selectedDistObj = SRI_LANKA_DISTRICTS.find((d) => d.name === district);

  function handleLocateMe() {
    if (!navigator.geolocation) {
      setLocationNote('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setLocationNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onUpdateCoords(coords);
        const nearest = findNearestDistrict(coords.lat, coords.lng);
        setDistrict(nearest.name);
        setSort('nearest');
        setLocationNote(`Showing distances near ${nearest.name}`);
        setLocating(false);
      },
      () => {
        setLocationNote('Location permission denied. Select your Sri Lanka district manually.');
        setLocating(false);
      },
      { timeout: 6000 }
    );
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim() && onRecordSearch) {
      onRecordSearch(query.trim());
    }
  }

  function toggleCompare(provider: ProviderCardData) {
    setCompareList((prev) => {
      if (prev.some((p) => p.id === provider.id)) {
        return prev.filter((p) => p.id !== provider.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), provider];
      }
      return [...prev, provider];
    });
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4 overflow-x-clip">
      {/* Compact Native Search & Controls */}
      <form onSubmit={handleSearchSubmit} className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 relative min-w-0">
            <Search className="w-4 h-4 text-neutral-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pros, trades, or skills..."
              className="w-full h-11 pl-10 pr-9 text-sm bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] placeholder:text-neutral-400 dark:placeholder:text-zinc-500 border border-neutral-200 dark:border-white/[0.1] shadow-[inset_0_1px_0_rgba(163,230,0,0.14),0_0_22px_rgba(163,230,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.07)] rounded-2xl focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            aria-label="Near me"
            title="Near me"
            className="h-11 px-3 sm:px-3.5 text-xs font-medium text-[#0A0A0A] dark:text-[#F5F5F7] bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.1] hover:border-[#0A0A0A] dark:hover:border-white/30 rounded-2xl inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{locating ? 'Locating' : 'Near me'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="Toggle filters"
            className={`h-11 px-3 sm:px-3.5 text-xs font-semibold rounded-2xl border inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
              showFilters || activeFilterCount > 0
                ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] border-[#0A0A0A] dark:border-[#A3E600]'
                : 'bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border-neutral-200 dark:border-white/[0.1]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="text-[11px] font-mono tabular-nums">({activeFilterCount})</span>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 min-w-0">
          <select
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setCity('');
            }}
            aria-label="Filter by district"
            className="h-9 min-w-0 max-w-[48%] sm:max-w-none truncate px-2.5 sm:px-3 text-xs font-medium bg-white dark:bg-[#111114] dark:[&>option]:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-xl focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
          >
            <option value="">All Sri Lanka</option>
            {SRI_LANKA_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name} District
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs min-w-0 shrink-0">
            <span className="text-neutral-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              {providers.length} pros
            </span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort results"
              className="h-9 max-w-[132px] sm:max-w-none px-2 sm:px-2.5 border border-neutral-200 dark:border-white/[0.1] rounded-xl bg-white dark:bg-[#111114] dark:[&>option]:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] font-medium"
            >
              <option value="recommended">Recommended</option>
              <option value="nearest">Nearest</option>
              <option value="rating">Top rated</option>
              <option value="price_low">Lowest LKR</option>
            </select>
          </div>
        </div>

        {locationNote && (
          <p className="text-xs text-neutral-600 dark:text-zinc-300">{locationNote}</p>
        )}
      </form>

      {/* Collapsible Filter Panel */}
      {showFilters && (
        <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {selectedDistObj && (
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Filter by city"
                className="h-9 px-2.5 border border-neutral-200 dark:border-white/[0.1] rounded-xl bg-neutral-50 dark:bg-[#18181D] text-neutral-700 dark:text-zinc-200"
              >
                <option value="">All cities in {selectedDistObj.name}</option>
                {selectedDistObj.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <select
              value={maxDistanceKm}
              onChange={(e) => setMaxDistanceKm(e.target.value)}
              aria-label="Maximum distance"
              className="h-9 px-2.5 border border-neutral-200 dark:border-white/[0.1] rounded-xl bg-neutral-50 dark:bg-[#18181D] text-neutral-700 dark:text-zinc-200"
            >
              <option value="0">Any distance</option>
              <option value="15">Within 15 km</option>
              <option value="30">Within 30 km</option>
              <option value="60">Within 60 km</option>
            </select>

            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              aria-label="Minimum rating"
              className="h-9 px-2.5 border border-neutral-200 dark:border-white/[0.1] rounded-xl bg-neutral-50 dark:bg-[#18181D] text-neutral-700 dark:text-zinc-200"
            >
              <option value="0">All ratings</option>
              <option value="4">4.0+ stars</option>
              <option value="4.5">4.5+ stars</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="rounded border-neutral-300 dark:border-neutral-600 accent-[#0A0A0A] dark:accent-[#A3E600]"
                />
                <span>Available now</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="rounded border-neutral-300 dark:border-neutral-600 accent-[#0A0A0A] dark:accent-[#A3E600]"
                />
                <span>Verified only</span>
              </label>
            </div>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCity('');
                  setMaxDistanceKm('0');
                  setAvailableOnly(false);
                  setVerifiedOnly(false);
                  setMinRating('0');
                }}
                className="text-xs font-semibold text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-[#A3E600]"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Horizontal Scrollable Category & Subcategory Strips */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => {
              setCategory('');
              setSubcategory('');
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              category === ''
                ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] font-semibold'
                : 'bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] text-neutral-700 dark:text-zinc-300'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                setSubcategory('');
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                category === cat.id
                  ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] font-semibold'
                  : 'bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] text-neutral-700 dark:text-zinc-300'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {selectedCatObj && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSubcategory('')}
              className={`px-2.5 py-1 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                subcategory === ''
                  ? 'border-[#0A0A0A] dark:border-[#A3E600] bg-[#0A0A0A] dark:bg-[#A3E600] text-white dark:text-[#050507] font-medium'
                  : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300'
              }`}
            >
              All {selectedCatObj.name}
            </button>
            {selectedCatObj.subcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubcategory(sub)}
                className={`px-2.5 py-1 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  subcategory.toLowerCase() === sub.toLowerCase()
                    ? 'border-[#0A0A0A] dark:border-[#A3E600] bg-[#0A0A0A] dark:bg-[#A3E600] text-white dark:text-[#050507] font-medium'
                    : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-56 bg-neutral-100 dark:bg-[#18181D]/70 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : providers.length === 0 ? (
        <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-12 text-center mt-2">
          <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
            No matching service providers found
          </h3>
          <p className="text-sm text-neutral-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
            Try clearing one of your location or category filters to explore professionals available across nearby districts.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('');
              setSubcategory('');
              setDistrict('');
              setCity('');
              setMaxDistanceKm('0');
              setAvailableOnly(false);
              setVerifiedOnly(false);
              setMinRating('0');
            }}
            className="mt-4 px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] rounded-lg"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-2">
          {providers.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              isFavorite={currentUser?.favorites.includes(provider.id)}
              isCompared={compareList.some((c) => c.id === provider.id)}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={toggleCompare}
              onViewProfile={onViewProfile}
              onRequestService={onRequestService}
            />
          ))}
        </div>
      )}

      {/* Side-by-side comparison bar */}
      {compareList.length > 0 && (
        <div className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-4 left-1/2 -translate-x-1/2 z-40 bg-[#0A0A0A] dark:bg-[#18181D] text-white px-4 py-2.5 rounded-2xl border border-neutral-800 dark:border-white/[0.12] flex items-center gap-3 shadow-xl w-max max-w-[calc(100vw-2rem)]">
          <span className="text-xs font-medium truncate min-w-0">
            Compare ({compareList.length}/3):{' '}
            <span className="text-[#A3E600]">
              {compareList.map((p) => p.businessName || p.displayName).join(' vs ')}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setShowCompareModal(true)}
            className="px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] rounded-lg whitespace-nowrap shrink-0"
          >
            Compare Now
          </button>
          <button
            type="button"
            onClick={() => setCompareList([])}
            aria-label="Clear comparison"
            className="p-1 text-neutral-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showCompareModal && compareList.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-4xl my-auto overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                Side-by-side provider comparison
              </h2>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="p-1.5 text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-x-auto p-6">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-white/[0.08]">
                    <th className="py-2 pr-4 text-xs font-medium text-neutral-500 dark:text-zinc-400">Attribute</th>
                    {compareList.map((p) => (
                      <th key={p.id} className="py-2 px-4 font-display font-bold text-[#0A0A0A] dark:text-[#F5F5F7]">
                        {p.businessName || p.displayName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-[#0A0A0A] dark:text-neutral-200">
                  <tr>
                    <td className="py-3 pr-4 text-xs text-neutral-500 dark:text-zinc-400">Verification</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-xs font-medium">
                        {p.isVerified ? 'Verified Provider' : 'Standard Listing'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs text-neutral-500 dark:text-zinc-400">Rating</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 font-mono tabular-nums text-xs">
                        {p.reviewCount > 0 ? `${p.ratingAverage.toFixed(1)} (${p.reviewCount})` : 'New'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs text-neutral-500 dark:text-zinc-400">Starting LKR</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 font-mono font-semibold tabular-nums text-xs">
                        {formatLkr(p.startingPriceLkr)} {p.priceUnit}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs text-neutral-500 dark:text-zinc-400">Location</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-xs">
                        {p.city}, {p.district}
                        {typeof p.distanceKm === 'number' ? ` (${p.distanceKm} km)` : ''}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs text-neutral-500 dark:text-zinc-400">Experience</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-xs tabular-nums">
                        {p.experienceYears} years · {p.completedJobsCount} jobs
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs text-neutral-500 dark:text-zinc-400">Action</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => {
                            setShowCompareModal(false);
                            onRequestService(p);
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] rounded-lg"
                        >
                          Request Service
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
