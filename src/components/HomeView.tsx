import React, { useState } from 'react';
import { ArrowRight, LocateFixed, MapPin, Search } from 'lucide-react';
import type {
  CategoryItem,
  HomepageConfig,
  PlatformAnnouncement,
  PublicUser,
} from '../../shared/types.ts';
import { findNearestDistrict, SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { ProviderCard, type ProviderCardData } from './ProviderCard.tsx';

interface HomeViewProps {
  categories: CategoryItem[];
  homepageConfig: HomepageConfig;
  announcements: PlatformAnnouncement[];
  featuredProviders: ProviderCardData[];
  nearbyProviders: ProviderCardData[];
  recentlyViewed: ProviderCardData[];
  currentUser: PublicUser | null;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  onUpdateCoords: (coords: { lat: number; lng: number } | null) => void;
  onSearch: (query: string, district?: string) => void;
  onBrowseCategory: (categoryId: string) => void;
  onViewProfile: (provider: ProviderCardData) => void;
  onRequestService: (provider: ProviderCardData) => void;
  onToggleFavorite: (providerId: string) => void;
  onOpenBecomeProvider: () => void;
}

export function HomeView({
  categories,
  homepageConfig,
  featuredProviders,
  nearbyProviders,
  recentlyViewed,
  currentUser,
  selectedDistrict,
  onSelectDistrict,
  onUpdateCoords,
  onSearch,
  onBrowseCategory,
  onViewProfile,
  onRequestService,
  onToggleFavorite,
  onOpenBecomeProvider,
}: HomeViewProps) {
  const [searchInput, setSearchInput] = useState('');
  const [locating, setLocating] = useState(false);
  const [feedTab, setFeedTab] = useState<'nearby' | 'featured' | 'recent'>('nearby');

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSearch(searchInput, selectedDistrict);
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onUpdateCoords(coords);
        const nearest = findNearestDistrict(coords.lat, coords.lng);
        onSelectDistrict(nearest.name);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  }

  const activeList =
    feedTab === 'featured'
      ? featuredProviders
      : feedTab === 'recent'
        ? recentlyViewed
        : nearbyProviders;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 pb-8 space-y-6 overflow-x-clip">
      {/* Preserved top spacing where the announcement strip used to sit */}
      <div className="h-8 sm:h-9" aria-hidden="true" />

      {/* Hero Section (Restored Above-the-Fold Split Hero + 4 Metrics) */}
      <section className="relative rounded-3xl p-4 sm:p-6 lg:p-8 bg-white/85 dark:bg-[#0D0E12]/90 border border-neutral-200/90 dark:border-white/[0.08] shadow-[inset_0_1px_0_rgba(163,230,0,0.18),0_0_48px_rgba(163,230,0,0.14)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.09),0_0_48px_rgba(163,230,0,0.045)] overflow-hidden">
        {/* Soft static ambient glow behind hero in both light and dark mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#A3E600]/[0.18] dark:bg-[#A3E600]/[0.07] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-0 w-72 h-72 rounded-full bg-[#A3E600]/[0.14] dark:bg-[#A3E600]/[0.05] blur-3xl"
        />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Hero Left Column */}
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-medium text-neutral-500 dark:text-zinc-400">
              Service to your doorsteps · Across 25 districts in Sri Lanka
            </p>

            <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[46px] text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight leading-[1.06] [text-shadow:0_0_24px_rgba(163,230,0,0.28)] dark:[text-shadow:0_0_26px_rgba(163,230,0,0.16)]">
              {homepageConfig.heroHeadline || 'Find the right person. Get it done.'}
            </h1>

            <p className="text-sm sm:text-base text-neutral-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              {homepageConfig.heroSubheadline ||
                'Connect directly with verified electricians, plumbers, photographers, mechanics, cleaners, and designers across Sri Lanka.'}
            </p>

            {/* Integrated Search Capsule */}
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col sm:flex-row sm:items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#14151A] border border-neutral-200 dark:border-white/[0.1] focus-within:border-[#0A0A0A] dark:focus-within:border-[#A3E600]/60 shadow-[inset_0_1px_0_rgba(163,230,0,0.16),0_0_28px_rgba(163,230,0,0.14)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.08),0_0_24px_rgba(163,230,0,0.04)] transition-colors"
            >
              <div className="flex items-center gap-2.5 pl-3 pr-2 flex-1 min-w-0">
                <Search className="w-4 h-4 text-neutral-400 dark:text-zinc-500 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="What do you need done? (e.g., electrician, plumber...)"
                  className="w-full py-2 text-sm text-[#0A0A0A] dark:text-[#F5F5F7] placeholder:text-neutral-400 dark:placeholder:text-zinc-500 bg-transparent focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 pl-2 sm:pl-0 border-t sm:border-t-0 sm:border-l border-neutral-200 dark:border-white/[0.08] pt-1.5 sm:pt-0 sm:pl-2.5">
                <div className="inline-flex items-center gap-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#65A30D] dark:text-[#A3E600] shrink-0" />
                  <select
                    value={selectedDistrict}
                    onChange={(e) => onSelectDistrict(e.target.value)}
                    aria-label="Select Sri Lanka district"
                    className="min-w-0 max-w-[138px] sm:max-w-none truncate text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] bg-transparent dark:[&>option]:bg-[#18181D] focus:outline-none pr-1"
                  >
                    <option value="">All Sri Lanka</option>
                    {SRI_LANKA_DISTRICTS.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    title="Detect my district"
                    aria-label="Detect my current district"
                    className="p-1.5 rounded-lg text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-[#A3E600] transition-colors shrink-0"
                  >
                    <LocateFixed className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <button
                  type="submit"
                  className="px-4 sm:px-5 min-h-[40px] text-xs font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-[0_6px_20px_rgba(163,230,0,0.34)] dark:shadow-[0_4px_18px_rgba(163,230,0,0.22)]"
                >
                  Find Services
                </button>
              </div>
            </form>
          </div>

          {/* Hero Right Visual Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-3xl overflow-hidden aspect-[16/10] lg:aspect-[5/4] border border-[#A3E600]/45 dark:border-[#A3E600]/20 shadow-[0_0_36px_rgba(163,230,0,0.20)] dark:shadow-[0_0_36px_rgba(163,230,0,0.08)] bg-neutral-900">
              <img
                src="/src/assets/images/hero_tasco_craftsman_1795697181924.jpg"
                alt="Verified electrician installing lighting in Sri Lanka"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                <p className="text-xs font-semibold text-[#A3E600] [text-shadow:0_0_12px_rgba(163,230,0,0.45)]">
                  Verified Professionals
                </p>
                <p className="text-xs sm:text-sm text-white/95 font-medium leading-snug mt-1">
                  Compare profiles, transparent LKR quotations, and verified customer reviews in one place.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4-Metric Strip */}
        <div className="relative mt-6 pt-5 border-t border-neutral-200/80 dark:border-white/[0.08] grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div>
            <p className="font-display font-bold text-base sm:text-lg text-[#0A0A0A] dark:text-[#F5F5F7] [text-shadow:0_0_16px_rgba(163,230,0,0.30)] dark:[text-shadow:0_0_14px_rgba(163,230,0,0.14)]">
              25 Districts
            </p>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
              Island-wide local area discovery
            </p>
          </div>
          <div>
            <p className="font-display font-bold text-base sm:text-lg text-[#0A0A0A] dark:text-[#F5F5F7] [text-shadow:0_0_16px_rgba(163,230,0,0.30)] dark:[text-shadow:0_0_14px_rgba(163,230,0,0.14)]">
              6 Categories
            </p>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
              Home, personal, tech, vehicle & creative
            </p>
          </div>
          <div>
            <p className="font-display font-bold text-base sm:text-lg text-[#0A0A0A] dark:text-[#F5F5F7] [text-shadow:0_0_16px_rgba(163,230,0,0.30)] dark:[text-shadow:0_0_14px_rgba(163,230,0,0.14)]">
              LKR Quotes
            </p>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
              Clear upfront pricing before confirmation
            </p>
          </div>
          <div>
            <p className="font-display font-bold text-base sm:text-lg text-[#0A0A0A] dark:text-[#F5F5F7] [text-shadow:0_0_16px_rgba(163,230,0,0.30)] dark:[text-shadow:0_0_14px_rgba(163,230,0,0.14)]">
              Verified Only
            </p>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
              Reviews tied to completed bookings
            </p>
          </div>
        </div>
      </section>

      {/* Horizontal Category Strip (Kept cleanly without Quick chips) */}
      <section className="w-full max-w-full flex items-center gap-2 overflow-x-auto overscroll-x-contain no-scrollbar pb-1 [-webkit-overflow-scrolling:touch]">
        <button
          type="button"
          onClick={() => onSearch('')}
          className="px-3.5 min-h-[36px] text-xs font-semibold rounded-xl bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] shadow-[0_4px_16px_rgba(163,230,0,0.24)] dark:shadow-[0_4px_16px_rgba(163,230,0,0.2)] whitespace-nowrap shrink-0"
        >
          All Services
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onBrowseCategory(cat.id)}
            className="px-3.5 min-h-[36px] text-xs font-medium rounded-xl bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] text-neutral-700 dark:text-zinc-300 hover:border-[#A3E600]/70 dark:hover:border-[#A3E600]/35 shadow-[inset_0_1px_0_rgba(163,230,0,0.14),0_2px_10px_rgba(163,230,0,0.08)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.07)] whitespace-nowrap shrink-0 transition-colors"
          >
            {cat.name}
          </button>
        ))}
      </section>

      {/* Main Feed Switcher & Provider Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-neutral-100 dark:bg-[#14151A] border border-neutral-200/80 dark:border-white/[0.07] shadow-[inset_0_1px_0_rgba(163,230,0,0.14),0_2px_12px_rgba(163,230,0,0.08)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.07)]">
            <button
              type="button"
              onClick={() => setFeedTab('nearby')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                feedTab === 'nearby'
                  ? 'bg-white dark:bg-[#A3E600] text-[#0A0A0A] shadow-[0_2px_12px_rgba(163,230,0,0.26)] dark:shadow-[0_2px_12px_rgba(163,230,0,0.2)]'
                  : 'text-neutral-600 dark:text-zinc-400'
              }`}
            >
              {selectedDistrict ? `Near ${selectedDistrict}` : 'Nearby'}
            </button>
            <button
              type="button"
              onClick={() => setFeedTab('featured')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                feedTab === 'featured'
                  ? 'bg-white dark:bg-[#A3E600] text-[#0A0A0A] shadow-[0_2px_12px_rgba(163,230,0,0.26)] dark:shadow-[0_2px_12px_rgba(163,230,0,0.2)]'
                  : 'text-neutral-600 dark:text-zinc-400'
              }`}
            >
              Top Rated
            </button>
            {recentlyViewed.length > 0 && (
              <button
                type="button"
                onClick={() => setFeedTab('recent')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                  feedTab === 'recent'
                    ? 'bg-white dark:bg-[#A3E600] text-[#0A0A0A] shadow-[0_2px_12px_rgba(163,230,0,0.26)] dark:shadow-[0_2px_12px_rgba(163,230,0,0.2)]'
                    : 'text-neutral-600 dark:text-zinc-400'
                }`}
              >
                Recent
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSearch('', selectedDistrict)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600] [text-shadow:0_0_12px_rgba(163,230,0,0.35)] dark:[text-shadow:0_0_12px_rgba(163,230,0,0.25)] hover:underline whitespace-nowrap shrink-0"
          >
            <span>See all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeList.slice(0, 6).map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              isFavorite={currentUser?.favorites.includes(provider.id)}
              onToggleFavorite={onToggleFavorite}
              onViewProfile={onViewProfile}
              onRequestService={onRequestService}
            />
          ))}
        </div>
      </section>

      {/* Subtle 1-row Provider Invite (only if not already a provider) */}
      {currentUser?.role !== 'provider' && (
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] shadow-[inset_0_1px_0_rgba(163,230,0,0.16),0_0_32px_rgba(163,230,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.08),0_0_28px_rgba(163,230,0,0.04)]">
          <div>
            <p className="text-sm font-display font-bold text-[#0A0A0A] dark:text-[#F5F5F7] [text-shadow:0_0_14px_rgba(163,230,0,0.28)] dark:[text-shadow:0_0_14px_rgba(163,230,0,0.14)]">
              Offer your skills on tasco.
            </p>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
              Set your LKR rates and receive direct customer requests.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBecomeProvider}
            className="px-4 min-h-[40px] text-xs font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto shadow-[0_6px_20px_rgba(163,230,0,0.32)] dark:shadow-[0_4px_18px_rgba(163,230,0,0.2)]"
          >
            Become a Provider
          </button>
        </section>
      )}
    </div>
  );
}
