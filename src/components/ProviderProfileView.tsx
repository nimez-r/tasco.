import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  CheckCircle2,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { PublicUser, ReviewItem } from '../../shared/types.ts';
import { apiRequest, formatLkr } from '../lib/api.ts';
import { ProviderAvatar, type ProviderCardData } from './ProviderCard.tsx';

interface ProviderProfileViewProps {
  providerId: string;
  initialProvider?: ProviderCardData | null;
  currentUser: PublicUser | null;
  onBack: () => void;
  onRequestService: (provider: ProviderCardData) => void;
  onMessageProvider: (provider: ProviderCardData) => void;
  onToggleFavorite: (providerId: string) => void;
  onToggleBlock: (providerId: string) => void;
  onRequireAuth: () => void;
}

export function ProviderProfileView({
  providerId,
  initialProvider,
  currentUser,
  onBack,
  onRequestService,
  onMessageProvider,
  onToggleFavorite,
  onToggleBlock,
  onRequireAuth,
}: ProviderProfileViewProps) {
  const [provider, setProvider] = useState<ProviderCardData | null>(initialProvider || null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Unprofessional conduct or misleading listing');
  const [reportDetails, setReportDetails] = useState('');
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ provider: ProviderCardData; reviews: ReviewItem[] }>(`/api/providers/${providerId}`)
      .then((res) => {
        if (!active) return;
        setProvider(res.provider);
        setReviews(res.reviews);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providerId]);

  if (!provider && loading) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="h-40 bg-neutral-100 dark:bg-neutral-800/70 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!provider) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-16 text-center">
        <p className="text-sm text-neutral-600 dark:text-neutral-300">This provider profile is currently unavailable.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] rounded-lg"
        >
          Back to directory
        </button>
      </div>
    );
  }

  const isFavorite = currentUser?.favorites.includes(provider.id) || false;
  const isBlocked = currentUser?.blockedProviderIds?.includes(provider.id) || false;

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'provider',
          targetId: provider!.id,
          targetName: provider!.businessName || provider!.displayName,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setReportFeedback('Your report has been logged for administrator review.');
      setReportDetails('');
      setTimeout(() => {
        setShowReportModal(false);
        setReportFeedback(null);
      }, 1500);
    } catch (err) {
      setReportFeedback(err instanceof Error ? err.message : 'Unable to submit report');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to professionals</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (currentUser ? onToggleFavorite(provider.id) : onRequireAuth())}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              isFavorite
                ? 'border-[#0A0A0A] dark:border-[#A3E600] bg-[#A3E600]/25 text-[#0A0A0A] dark:text-[#A3E600]'
                : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300 hover:border-neutral-400 dark:hover:border-neutral-500'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#0A0A0A] dark:fill-[#A3E600]' : ''}`} />
            <span>{isFavorite ? 'Saved' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={() => (currentUser ? setShowReportModal(true) : onRequireAuth())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report</span>
          </button>
          {currentUser && (
            <button
              type="button"
              onClick={() => onToggleBlock(provider.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-red-300 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{isBlocked ? 'Unblock' : 'Block'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Hero Cover + Identity Header */}
      <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="h-40 sm:h-52 bg-[#0A0A0A] relative overflow-hidden">
          {provider.coverPhoto ? (
            <img
              src={provider.coverPhoto}
              alt={`${provider.businessName} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-80"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#18181D] via-[#111114] to-[#050507]" />
          )}
        </div>

        <div className="px-6 sm:px-8 pb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 -mt-10 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              <div className="p-1 bg-white dark:bg-[#111114] rounded-2xl border border-neutral-200 dark:border-white/[0.08] w-fit">
                <ProviderAvatar
                  src={provider.profilePhoto}
                  name={provider.displayName}
                  sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                />
              </div>
              <div className="pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
                    {provider.businessName || provider.displayName}
                  </h1>
                  {provider.isVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F6212] dark:text-[#A3E600]">
                      <CheckCircle2 className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600]" />
                      <span>Verified Provider</span>
                    </span>
                  )}
                  {provider.idVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 dark:text-zinc-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0A0A0A] dark:text-neutral-200" />
                      <span>ID Checked</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-neutral-600 dark:text-zinc-300 mt-1">
                  {provider.displayName} · {provider.categoryName || provider.subcategories[0]} ·{' '}
                  {provider.experienceYears} years experience
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onMessageProvider(provider)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-neutral-100 border border-neutral-300 dark:border-white/[0.1] rounded-xl hover:border-[#0A0A0A] dark:hover:border-neutral-400 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Message</span>
              </button>
              <button
                type="button"
                onClick={() => onRequestService(provider)}
                className="px-5 py-2.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors whitespace-nowrap"
              >
                Request Service
              </button>
            </div>
          </div>

          {/* 4-column key metadata bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-6 border-t border-neutral-100 dark:border-white/[0.08]">
            <div>
              <span className="block text-xs text-neutral-500 dark:text-zinc-400">Customer rating</span>
              <span className="mt-1 inline-flex items-center gap-1.5 font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7] tabular-nums">
                <Star className="w-4 h-4 fill-[#A3E600] text-[#65A30D] dark:text-[#A3E600]" />
                {provider.reviewCount > 0 ? provider.ratingAverage.toFixed(1) : 'New'}
                <span className="text-xs font-normal text-neutral-500 dark:text-zinc-400">
                  ({provider.reviewCount} {provider.reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              </span>
            </div>
            <div>
              <span className="block text-xs text-neutral-500 dark:text-zinc-400">Starting rate</span>
              <span className="mt-1 block font-mono font-semibold text-lg text-[#0A0A0A] dark:text-[#F5F5F7] tabular-nums">
                {formatLkr(provider.startingPriceLkr)}{' '}
                <span className="text-xs font-sans font-normal text-neutral-500 dark:text-zinc-400">{provider.priceUnit}</span>
              </span>
            </div>
            <div>
              <span className="block text-xs text-neutral-500 dark:text-zinc-400">Primary location</span>
              <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                <MapPin className="w-4 h-4 text-neutral-400 shrink-0" />
                {provider.city}, {provider.district}
              </span>
            </div>
            <div>
              <span className="block text-xs text-neutral-500 dark:text-zinc-400">Availability</span>
              <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                <CalendarClock className="w-4 h-4 text-neutral-400 shrink-0" />
                {provider.workingHours}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6">
            <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">About this professional</h2>
            <p className="text-sm text-neutral-700 dark:text-zinc-300 mt-3 leading-relaxed">{provider.bio}</p>

            <div className="mt-6 pt-5 border-t border-neutral-100 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-semibold text-neutral-500 dark:text-zinc-400 mb-2">Services offered</h3>
                <ul className="space-y-1.5 text-sm text-[#0A0A0A] dark:text-neutral-200">
                  {provider.subcategories.map((sub) => (
                    <li key={sub}>· {sub}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-neutral-500 dark:text-zinc-400 mb-2">Core skills</h3>
                <ul className="space-y-1.5 text-sm text-[#0A0A0A] dark:text-neutral-200">
                  {(provider.skills.length > 0 ? provider.skills : provider.subcategories).map((skill) => (
                    <li key={skill}>· {skill}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {provider.portfolio.length > 0 && (
            <section className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6">
              <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">Recent work</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                {provider.portfolio.map((item) => (
                  <div key={item.id} className="border border-neutral-200 dark:border-white/[0.08] rounded-xl overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover bg-neutral-100 dark:bg-neutral-800"
                    />
                    <div className="p-3.5">
                      <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{item.title}</h3>
                      {item.caption && <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">{item.caption}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                Customer reviews ({reviews.length})
              </h2>
              <span className="text-xs text-neutral-500 dark:text-zinc-400">Only verified completed bookings can review</span>
            </div>

            {reviews.length === 0 ? (
              <p className="text-sm text-neutral-500 dark:text-zinc-400 mt-4">
                No verified reviews yet. Book this service through tasco. to be the first to review.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-white/[0.06] mt-4">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-4 first:pt-2 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                        <span>{rev.customerName}</span>
                        {rev.verifiedBooking && (
                          <span className="text-xs font-normal text-[#3F6212] dark:text-[#A3E600]">· Verified booking</span>
                        )}
                      </div>
                      <span className="text-xs text-neutral-400 dark:text-neutral-500 font-mono tabular-nums">
                        {new Date(rev.createdAt).toLocaleDateString('en-LK')}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 mt-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating ? 'fill-[#A3E600] text-[#65A30D] dark:text-[#A3E600]' : 'text-neutral-200 dark:text-neutral-700'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-sm text-neutral-700 dark:text-zinc-300 mt-2 leading-relaxed">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Contact & Coverage */}
        <aside className="space-y-6">
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">Service coverage & contact</h2>
            <div className="space-y-3 text-sm">
              <div>
                <span className="block text-xs text-neutral-500 dark:text-zinc-400">Districts covered</span>
                <p className="text-[#0A0A0A] dark:text-neutral-100 font-medium mt-0.5">
                  {provider.coverageDistricts.join(', ')}
                </p>
              </div>
              <div>
                <span className="block text-xs text-neutral-500 dark:text-zinc-400">Completed jobs on tasco.</span>
                <p className="text-[#0A0A0A] dark:text-neutral-100 font-mono font-semibold tabular-nums mt-0.5">
                  {provider.completedJobsCount}
                </p>
              </div>
              <div>
                <span className="block text-xs text-neutral-500 dark:text-zinc-400">Response speed</span>
                <p className="text-[#0A0A0A] dark:text-neutral-100 mt-0.5">{provider.responseTimeLabel}</p>
              </div>
              <div>
                <span className="block text-xs text-neutral-500 dark:text-zinc-400">Direct phone</span>
                <p className="inline-flex items-center gap-1.5 text-[#0A0A0A] dark:text-neutral-100 font-mono text-xs mt-0.5 tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-neutral-400" />
                  {provider.phone}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 dark:border-white/[0.08] space-y-2">
              <button
                type="button"
                onClick={() => onRequestService(provider)}
                className="w-full py-2.5 px-4 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors"
              >
                Request Quotation / Book
              </button>
              <button
                type="button"
                onClick={() => onMessageProvider(provider)}
                className="w-full py-2.5 px-4 text-xs font-medium text-[#0A0A0A] dark:text-neutral-100 border border-neutral-200 dark:border-white/[0.1] hover:border-neutral-400 dark:hover:border-neutral-500 rounded-xl transition-colors"
              >
                Ask a Question
              </button>
            </div>
          </div>
        </aside>
      </div>

      {showReportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-md my-auto p-6">
            <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">Report listing or issue</h3>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
              Reports are reviewed privately by tasco. trust and safety administrators.
            </p>
            <form onSubmit={handleSubmitReport} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7]"
                >
                  <option>Unprofessional conduct or misleading listing</option>
                  <option>Pricing dispute or hidden charges</option>
                  <option>No-show on confirmed booking</option>
                  <option>Safety concern</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Details</label>
                <textarea
                  required
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Share details so our team can investigate..."
                  className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7]"
                />
              </div>
              {reportFeedback && (
                <p className="text-xs font-medium text-[#3F6212] dark:text-[#A3E600]">{reportFeedback}</p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-600 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#A3E600] rounded-lg"
                >
                  Submit Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
