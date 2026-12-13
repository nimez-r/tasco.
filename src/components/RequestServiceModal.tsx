import React, { useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import type { PublicUser, ServiceRequest } from '../../shared/types.ts';
import { SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { apiRequest, formatLkr, readImageFileAsDataUrl } from '../lib/api.ts';
import type { ProviderCardData } from './ProviderCard.tsx';

interface RequestServiceModalProps {
  provider: ProviderCardData | null;
  currentUser: PublicUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onSubmitted: (request: ServiceRequest) => void;
}

export function RequestServiceModal({
  provider,
  currentUser,
  onClose,
  onRequireAuth,
  onSubmitted,
}: RequestServiceModalProps) {
  const defaultSavedAddress =
    currentUser?.savedAddresses?.find((a) => a.isDefault) || currentUser?.savedAddresses?.[0];

  const [subcategory, setSubcategory] = useState(provider?.subcategories[0] || 'General Service');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [district, setDistrict] = useState(
    defaultSavedAddress?.district || currentUser?.district || provider?.district || 'Colombo'
  );
  const [city, setCity] = useState(
    defaultSavedAddress?.city || currentUser?.city || provider?.city || 'Colombo 05 (Havelock Town)'
  );
  const [addressNote, setAddressNote] = useState(defaultSavedAddress?.addressNote || '');
  const [preferredDate, setPreferredDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [preferredTime, setPreferredTime] = useState<string>(
    currentUser?.preferences?.defaultTimeWindow || 'Morning (8:00 AM – 12:00 PM)'
  );
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  const [referencePhotos, setReferencePhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!provider) return null;

  const districtObj = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];

  function handleDistrictChange(val: string) {
    setDistrict(val);
    const found = SRI_LANKA_DISTRICTS.find((d) => d.name === val);
    if (found && found.cities[0]) {
      setCity(found.cities[0]);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 4 - referencePhotos.length);
    setError(null);
    for (const file of files) {
      try {
        const dataUrl = await readImageFileAsDataUrl(file);
        setReferencePhotos((prev) => [...prev, dataUrl].slice(0, 4));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to attach image');
      }
    }
    e.target.value = '';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ request: ServiceRequest }>('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          providerId: provider!.id,
          subcategory,
          title,
          description,
          district,
          city,
          addressNote,
          preferredDate,
          preferredTime,
          additionalRequirements,
          referencePhotos,
        }),
      });
      onSubmitted(res.request);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send request');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll"
      role="dialog"
      aria-modal="true"
      aria-label="Submit service request"
    >
      <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-xl my-auto overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
              Request service from {provider.businessName || provider.displayName}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              Starting from {formatLkr(provider.startingPriceLkr)} {provider.priceUnit} · {provider.district}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close request form"
            className="p-2 text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[78dvh] overflow-y-auto ios-scroll">
          {!currentUser && (
            <div className="p-3.5 bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-xl flex items-center justify-between gap-3">
              <p className="text-xs text-neutral-600 dark:text-zinc-300">
                Sign in or create a free customer account to submit your service request and receive LKR quotes.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Service needed</label>
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                {provider.subcategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Request title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Main breaker keeps tripping"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Job description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what needs to be done, property type, or any issues noticed..."
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
          </div>

          {currentUser?.savedAddresses && currentUser.savedAddresses.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1.5">
                Quick-fill saved address
              </span>
              <div className="flex flex-wrap gap-1.5">
                {currentUser.savedAddresses.map((addr) => {
                  const active =
                    district === addr.district &&
                    city === addr.city &&
                    addressNote === addr.addressNote;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setDistrict(addr.district);
                        setCity(addr.city);
                        setAddressNote(addr.addressNote);
                      }}
                      className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] border-[#0A0A0A] dark:border-[#A3E600] font-semibold'
                          : 'bg-neutral-50 dark:bg-[#18181D] text-neutral-700 dark:text-zinc-300 border-neutral-200 dark:border-white/[0.08]'
                      }`}
                    >
                      {addr.label} · {addr.city}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">District</label>
              <select
                value={district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                {SRI_LANKA_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">City / Town</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                {districtObj.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Street / Landmark note (optional)</label>
            <input
              type="text"
              value={addressNote}
              onChange={(e) => setAddressNote(e.target.value)}
              placeholder="e.g., Near Havelock Road junction, 2nd floor apartment"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Preferred date</label>
              <input
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Preferred time window</label>
              <select
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                <option value="Morning (8:00 AM – 12:00 PM)">Morning (8:00 AM – 12:00 PM)</option>
                <option value="Afternoon (12:00 PM – 4:00 PM)">Afternoon (12:00 PM – 4:00 PM)</option>
                <option value="Evening (4:00 PM – 7:00 PM)">Evening (4:00 PM – 7:00 PM)</option>
                <option value="Flexible / Any time">Flexible / Any time</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
              Additional requirements (optional)
            </label>
            <input
              type="text"
              value={additionalRequirements}
              onChange={(e) => setAdditionalRequirements(e.target.value)}
              placeholder="e.g., Please bring a ladder or spare 32A breaker"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-zinc-300">
                Reference photos (optional, up to 4)
              </label>
              {referencePhotos.length < 4 && (
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0A0A0A] dark:text-[#A3E600] hover:underline cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Attach photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            {referencePhotos.length > 0 && (
              <div className="grid grid-cols-4 gap-2 mt-2">
                {referencePhotos.map((src, idx) => (
                  <div key={idx} className="relative group rounded-lg overflow-hidden border border-neutral-200 dark:border-white/[0.1] aspect-square">
                    <img src={src} alt={`Reference ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setReferencePhotos((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove photo"
                      className="absolute top-1 right-1 p-1 bg-black/70 text-white rounded-md opacity-90 hover:opacity-100"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-700 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg transition-colors disabled:opacity-60"
            >
              {submitting ? 'Sending Request...' : 'Send Service Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
