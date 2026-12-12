import React, { useState } from 'react';
import { CheckCircle2, Heart, MapPin, Star, Scale } from 'lucide-react';
import type { ProviderProfile } from '../../shared/types.ts';
import { formatLkr } from '../lib/api.ts';

export interface ProviderCardData extends ProviderProfile {
  categoryName?: string;
  distanceKm?: number | null;
}

interface ProviderCardProps {
  provider: ProviderCardData;
  isFavorite?: boolean;
  isCompared?: boolean;
  onToggleFavorite?: (providerId: string) => void;
  onToggleCompare?: (provider: ProviderCardData) => void;
  onViewProfile: (provider: ProviderCardData) => void;
  onRequestService: (provider: ProviderCardData) => void;
}

export function ProviderAvatar({
  src,
  name,
  sizeClass = 'w-14 h-14',
}: {
  src?: string;
  name: string;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-xl object-cover shrink-0 bg-[#F4F5F7] dark:bg-neutral-800`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-2xl shrink-0 bg-[#0A0A0A] dark:bg-[#18181D] border border-transparent dark:border-white/[0.08] text-[#A3E600] flex items-center justify-center font-display font-bold text-base tracking-tight`}
      aria-label={name}
    >
      {initials || 'T'}
    </div>
  );
}

export function ProviderCard({
  provider,
  isFavorite = false,
  isCompared = false,
  onToggleFavorite,
  onToggleCompare,
  onViewProfile,
  onRequestService,
}: ProviderCardProps) {
  const availabilityLabel =
    provider.availabilityStatus === 'available'
      ? 'Available'
      : provider.availabilityStatus === 'by_appointment'
        ? 'By appointment'
        : 'Busy';

  return (
    <article className="group bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] shadow-[inset_0_1px_0_rgba(163,230,0,0.16),0_0_26px_rgba(163,230,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(163,230,0,0.07),0_0_24px_rgba(163,230,0,0.035)] rounded-3xl p-5 flex flex-col justify-between transition-colors hover:border-[#A3E600]/60 dark:hover:border-[#A3E600]/30">
      <div>
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onViewProfile(provider)}
            className="flex items-start gap-3.5 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] dark:focus-visible:ring-[#A3E600] rounded-xl"
          >
            <ProviderAvatar src={provider.profilePhoto} name={provider.displayName} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-display font-semibold text-base text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                  {provider.businessName || provider.displayName}
                </h3>
                {provider.isVerified && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#3F6212] dark:text-[#A3E600] [text-shadow:0_0_10px_rgba(163,230,0,0.35)] dark:[text-shadow:0_0_10px_rgba(163,230,0,0.3)]"
                    title="Verified by tasco"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#65A30D] dark:text-[#A3E600] shrink-0" />
                    <span>Verified</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5 truncate">
                {provider.displayName}
                <span aria-hidden="true"> · </span>
                {provider.categoryName || provider.subcategories[0]}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {onToggleCompare && (
              <button
                type="button"
                onClick={() => onToggleCompare(provider)}
                aria-label={isCompared ? 'Remove from comparison' : 'Compare provider'}
                title={isCompared ? 'Remove from comparison' : 'Compare provider'}
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                  isCompared
                    ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507]'
                    : 'text-neutral-400 dark:text-zinc-500 hover:text-[#0A0A0A] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Scale className="w-4 h-4" />
              </button>
            )}
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(provider.id)}
                aria-label={isFavorite ? 'Remove from saved providers' : 'Save provider'}
                title={isFavorite ? 'Saved' : 'Save provider'}
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                  isFavorite
                    ? 'text-[#0A0A0A] dark:text-[#A3E600] bg-[#A3E600]/30 dark:bg-[#A3E600]/15'
                    : 'text-neutral-400 dark:text-zinc-500 hover:text-[#0A0A0A] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#0A0A0A] dark:fill-[#A3E600]' : ''}`} />
              </button>
            )}
          </div>
        </div>

        <p className="text-sm text-neutral-600 dark:text-zinc-300 mt-3.5 line-clamp-2 leading-relaxed">
          {provider.tagline}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1 text-[#0A0A0A] dark:text-zinc-100 font-medium">
            <MapPin className="w-3.5 h-3.5 text-neutral-400 dark:text-zinc-500" />
            {provider.city}, {provider.district}
          </span>
          {typeof provider.distanceKm === 'number' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{provider.distanceKm} km</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{provider.experienceYears} yrs exp</span>
        </div>

        <div className="mt-2 flex items-center gap-2 text-xs text-neutral-600 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1 font-medium text-[#0A0A0A] dark:text-[#F5F5F7] tabular-nums">
            <Star className="w-3.5 h-3.5 fill-[#A3E600] text-[#65A30D] dark:text-[#A3E600]" />
            {provider.reviewCount > 0 ? provider.ratingAverage.toFixed(1) : 'New'}
          </span>
          <span className="text-neutral-400 dark:text-zinc-500 tabular-nums">
            ({provider.reviewCount})
          </span>
          <span aria-hidden="true" className="text-neutral-300 dark:text-white/15">·</span>
          <span className="text-neutral-600 dark:text-zinc-300">{availabilityLabel}</span>
          <span aria-hidden="true" className="text-neutral-300 dark:text-white/15">·</span>
          <span className="text-neutral-500 dark:text-zinc-400">{provider.responseTimeLabel}</span>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-neutral-100 dark:border-white/[0.06] flex items-center justify-between gap-3">
        <div>
          <span className="block text-[11px] text-neutral-400 dark:text-zinc-500">Starting from</span>
          <span className="font-mono font-semibold text-sm text-[#0A0A0A] dark:text-[#F5F5F7] tabular-nums">
            {formatLkr(provider.startingPriceLkr)}
          </span>
          <span className="text-[11px] text-neutral-500 dark:text-zinc-400 ml-1">{provider.priceUnit}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onViewProfile(provider)}
            className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0A0A0A] dark:text-zinc-100 border border-neutral-200 dark:border-white/[0.1] rounded-xl hover:border-neutral-400 dark:hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => onRequestService(provider)}
            className="min-h-[40px] px-4 py-2 text-xs font-bold text-[#050507] bg-[#A3E600] rounded-xl hover:bg-[#95D600] transition-colors whitespace-nowrap shrink-0 shadow-[0_4px_18px_rgba(163,230,0,0.30)] dark:shadow-[0_4px_16px_rgba(163,230,0,0.18)]"
          >
            Request
          </button>
        </div>
      </div>
    </article>
  );
}
