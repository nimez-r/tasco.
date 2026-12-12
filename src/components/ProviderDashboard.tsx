import React, { useEffect, useState } from 'react';
import { CheckCircle2, ImagePlus, Send, Trash2 } from 'lucide-react';
import type {
  BookingMessage,
  CategoryItem,
  PortfolioItem,
  ProviderProfile,
  PublicUser,
  ServiceRequest,
} from '../../shared/types.ts';
import { SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { apiRequest, formatLkr, readImageFileAsDataUrl } from '../lib/api.ts';

interface ProviderDashboardProps {
  user: PublicUser;
  providerProfile: ProviderProfile | null;
  categories: CategoryItem[];
  onProfileUpdated: (profile: ProviderProfile, updatedUser?: PublicUser, newToken?: string) => void;
  onRefreshNotifications: () => void;
}

export function ProviderDashboard({
  user,
  providerProfile,
  categories,
  onProfileUpdated,
  onRefreshNotifications,
}: ProviderDashboardProps) {
  const [tab, setTab] = useState<'requests' | 'jobs' | 'messages' | 'profile'>(
    providerProfile ? 'requests' : 'profile'
  );
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [messages, setMessages] = useState<BookingMessage[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Quotation / alternative time modal
  const [quoteModalReq, setQuoteModalReq] = useState<ServiceRequest | null>(null);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteBreakdown, setQuoteBreakdown] = useState('');
  const [quoteDuration, setQuoteDuration] = useState('2–3 hours');
  const [altModalReq, setAltModalReq] = useState<ServiceRequest | null>(null);
  const [altDate, setAltDate] = useState('');
  const [altTime, setAltTime] = useState('Afternoon (12:00 PM – 4:00 PM)');
  const [altNote, setAltNote] = useState('');

  // Messaging state
  const [activeCustomerId, setActiveCustomerId] = useState('');
  const [msgText, setMsgText] = useState('');

  // Profile Editor state
  const [displayName, setDisplayName] = useState(providerProfile?.displayName || user.name);
  const [businessName, setBusinessName] = useState(providerProfile?.businessName || user.name);
  const [tagline, setTagline] = useState(providerProfile?.tagline || '');
  const [bio, setBio] = useState(providerProfile?.bio || '');
  const [primaryCategoryId, setPrimaryCategoryId] = useState(
    providerProfile?.primaryCategoryId || categories[0]?.id || 'cat-home'
  );
  const [subcategories, setSubcategories] = useState<string[]>(providerProfile?.subcategories || []);
  const [skillsInput, setSkillsInput] = useState((providerProfile?.skills || []).join(', '));
  const [experienceYears, setExperienceYears] = useState(String(providerProfile?.experienceYears ?? 2));
  const [district, setDistrict] = useState(providerProfile?.district || user.district);
  const [city, setCity] = useState(providerProfile?.city || user.city);
  const [coverageDistricts, setCoverageDistricts] = useState<string[]>(
    providerProfile?.coverageDistricts || [user.district]
  );
  const [startingPriceLkr, setStartingPriceLkr] = useState(
    String(providerProfile?.startingPriceLkr ?? 2500)
  );
  const [priceUnit, setPriceUnit] = useState<ProviderProfile['priceUnit']>(
    providerProfile?.priceUnit || 'per visit'
  );
  const [availabilityStatus, setAvailabilityStatus] = useState<ProviderProfile['availabilityStatus']>(
    providerProfile?.availabilityStatus || 'available'
  );
  const [workingHours, setWorkingHours] = useState(
    providerProfile?.workingHours || 'Mon–Sat · 8:00 AM – 6:00 PM'
  );
  const [phone, setPhone] = useState(providerProfile?.phone || user.phone);
  const [profilePhoto, setProfilePhoto] = useState(providerProfile?.profilePhoto || '');
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(providerProfile?.portfolio || []);
  const [newWorkTitle, setNewWorkTitle] = useState('');
  const [newWorkCaption, setNewWorkCaption] = useState('');

  async function loadProviderData() {
    if (!providerProfile) return;
    try {
      const [reqRes, msgRes] = await Promise.all([
        apiRequest<{ requests: ServiceRequest[] }>('/api/requests'),
        apiRequest<{ messages: BookingMessage[] }>('/api/messages'),
      ]);
      setRequests(reqRes.requests.filter((r) => r.providerId === providerProfile.id));
      setMessages(msgRes.messages);
      if (!activeCustomerId && msgRes.messages.length > 0) {
        setActiveCustomerId(msgRes.messages[0].customerId);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadProviderData();
  }, [providerProfile?.id]);

  async function handleRespond(
    requestId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ request: ServiceRequest }>(`/api/requests/${requestId}/respond`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request : r)));
      setFeedback(successMsg);
      onRefreshNotifications();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update request');
    }
  }

  async function handleSendQuotation(e: React.FormEvent) {
    e.preventDefault();
    if (!quoteModalReq) return;
    await handleRespond(
      quoteModalReq.id,
      {
        action: 'quote',
        amountLkr: Number(quoteAmount),
        breakdown: quoteBreakdown,
        estimatedDuration: quoteDuration,
      },
      'LKR quotation sent to customer.'
    );
    setQuoteModalReq(null);
    setQuoteAmount('');
    setQuoteBreakdown('');
  }

  async function handleProposeAlternative(e: React.FormEvent) {
    e.preventDefault();
    if (!altModalReq) return;
    await handleRespond(
      altModalReq.id,
      {
        action: 'propose_time',
        date: altDate,
        time: altTime,
        note: altNote,
      },
      'Alternative time proposed to customer.'
    );
    setAltModalReq(null);
    setAltNote('');
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest<{
        providerProfile: ProviderProfile;
        user: PublicUser;
        token: string;
      }>('/api/provider/profile', {
        method: 'POST',
        body: JSON.stringify({
          displayName,
          businessName,
          tagline,
          bio,
          primaryCategoryId,
          subcategories,
          skills: skillsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          experienceYears: Number(experienceYears),
          district,
          city,
          coverageDistricts,
          startingPriceLkr: Number(startingPriceLkr),
          priceUnit,
          availabilityStatus,
          workingHours,
          phone,
          profilePhoto,
          portfolio,
        }),
      });
      onProfileUpdated(res.providerProfile, res.user, res.token);
      setFeedback('Provider profile saved and live in tasco. search.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save provider profile');
    }
  }

  async function handleProfilePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setProfilePhoto(dataUrl);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Invalid photo');
    }
    e.target.value = '';
  }

  async function handleAddPortfolioPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setPortfolio((prev) => [
        ...prev,
        {
          id: `pf-${Date.now()}`,
          title: newWorkTitle.trim() || 'Completed Project',
          imageUrl: dataUrl,
          caption: newWorkCaption.trim(),
        },
      ]);
      setNewWorkTitle('');
      setNewWorkCaption('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Invalid portfolio image');
    }
    e.target.value = '';
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!providerProfile || !activeCustomerId || !msgText.trim()) return;
    try {
      const res = await apiRequest<{ message: BookingMessage }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          providerId: providerProfile.id,
          customerId: activeCustomerId,
          text: msgText,
        }),
      });
      setMessages((prev) => [...prev, res.message]);
      setMsgText('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to send reply');
    }
  }

  const incomingRequests = requests.filter((r) =>
    ['pending', 'quoted', 'alternative_proposed', 'accepted'].includes(r.status)
  );
  const activeAndCompleted = requests.filter((r) =>
    ['confirmed', 'completed', 'rejected', 'cancelled'].includes(r.status)
  );
  const selectedCatObj = categories.find((c) => c.id === primaryCategoryId) || categories[0];
  const distObj = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];
  const customerIds = Array.from(new Set(messages.map((m) => m.customerId)));
  const activeThread = messages.filter((m) => m.customerId === activeCustomerId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-white/[0.08]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-bold text-2xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
              Provider Workspace
            </h1>
            {providerProfile?.isVerified && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F6212] dark:text-[#A3E600]">
                <CheckCircle2 className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600]" />
                <span>Verified</span>
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
            {providerProfile
              ? `${providerProfile.businessName} · ${providerProfile.district}`
              : 'Set up your service listing to start receiving customer requests'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl">
          {[
            { id: 'requests', label: `Incoming (${incomingRequests.length})` },
            { id: 'jobs', label: `Bookings (${activeAndCompleted.length})` },
            { id: 'messages', label: `Messages (${customerIds.length})` },
            { id: 'profile', label: 'Profile & Portfolio' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="mt-4 px-4 py-3 text-xs font-medium bg-white dark:bg-[#111114] border border-neutral-300 dark:border-white/[0.1] rounded-xl text-[#0A0A0A] dark:text-[#F5F5F7] flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {tab === 'requests' && (
        <div className="mt-6 space-y-4">
          {incomingRequests.length === 0 ? (
            <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-10 text-center">
              <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">No incoming requests</h2>
              <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
                New service enquiries and quotation requests from customers will appear here.
              </p>
            </div>
          ) : (
            incomingRequests.map((req) => (
              <div key={req.id} className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-neutral-500 dark:text-zinc-400">
                      <span className="font-mono text-[#0A0A0A] dark:text-neutral-200 font-medium">{req.id}</span> ·{' '}
                      {req.customerName} · {req.city}, {req.district}
                    </p>
                    <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] mt-1">{req.title}</h3>
                    <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                      {req.subcategory} · Preferred: {req.preferredDate} ({req.preferredTime})
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600] capitalize">
                    {req.status.replace('_', ' ')}
                  </span>
                </div>

                <p className="text-sm text-neutral-700 dark:text-zinc-300">{req.description}</p>

                {req.quotation && (
                  <p className="text-xs font-mono text-[#0A0A0A] dark:text-neutral-200 bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-lg px-3 py-2">
                    Quoted: {formatLkr(req.quotation.amountLkr)} · {req.quotation.breakdown}
                  </p>
                )}

                <div className="pt-3 border-t border-neutral-100 dark:border-white/[0.08] flex flex-wrap items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setQuoteModalReq(req);
                      setQuoteAmount(String(providerProfile?.startingPriceLkr || 2500));
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                  >
                    Send LKR Quote
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleRespond(req.id, { action: 'accept' }, 'Request accepted.')
                    }
                    className="px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-lg"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAltModalReq(req);
                      setAltDate(req.preferredDate);
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
                  >
                    Suggest Time
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleRespond(req.id, { action: 'reject' }, 'Request declined.')
                    }
                    className="px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'jobs' && (
        <div className="mt-6 space-y-4">
          {activeAndCompleted.length === 0 ? (
            <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-10 text-center">
              <p className="text-xs text-neutral-500 dark:text-zinc-400">Confirmed and completed bookings appear here.</p>
            </div>
          ) : (
            activeAndCompleted.map((req) => (
              <div key={req.id} className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400">
                    <span className="font-mono text-[#0A0A0A] dark:text-neutral-200">{req.id}</span> · {req.customerName} ·{' '}
                    {req.preferredDate} ({req.preferredTime})
                  </p>
                  <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] mt-1">{req.title}</h3>
                  <p className="text-xs text-neutral-600 dark:text-zinc-400 mt-0.5 capitalize">
                    Status: <span className="font-semibold text-[#0A0A0A] dark:text-[#A3E600]">{req.status}</span>
                    {req.quotation ? ` · ${formatLkr(req.quotation.amountLkr)}` : ''}
                  </p>
                </div>
                {req.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={() =>
                      handleRespond(req.id, { action: 'complete' }, 'Booking marked completed.')
                    }
                    className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg whitespace-nowrap shrink-0"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="mt-6 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[420px]">
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-neutral-200 dark:border-white/[0.08] p-3 space-y-1">
            <p className="px-2 py-1.5 text-xs font-semibold text-neutral-500 dark:text-zinc-400">Customer Threads</p>
            {customerIds.length === 0 ? (
              <p className="px-2 py-4 text-xs text-neutral-500 dark:text-zinc-400">No customer messages yet.</p>
            ) : (
              customerIds.map((cid) => {
                const sample = messages.find((m) => m.customerId === cid && m.senderRole === 'customer');
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setActiveCustomerId(cid)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-colors ${
                      activeCustomerId === cid
                        ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] font-semibold'
                        : 'text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {sample?.senderName || cid}
                  </button>
                );
              })
            )}
          </div>
          <div className="md:col-span-8 flex flex-col justify-between p-4">
            <div className="space-y-3 overflow-y-auto max-h-[320px]">
              {activeThread.map((m) => {
                const mine = m.senderId === user.id;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs ${
                        mine
                          ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-white dark:text-[#0A0A0A]'
                          : 'bg-neutral-100 dark:bg-neutral-800 text-[#0A0A0A] dark:text-neutral-100'
                      }`}
                    >
                      <p className="font-semibold text-[11px] opacity-75 mb-0.5">{m.senderName}</p>
                      <p>{m.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            {activeCustomerId && (
              <form onSubmit={handleSendMessage} className="pt-3 mt-3 border-t border-neutral-100 dark:border-white/[0.08] flex gap-2">
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Reply to customer..."
                  className="flex-1 px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-xl focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
                <button
                  type="submit"
                  className="p-2.5 bg-[#A3E600] hover:bg-[#95D600] text-[#0A0A0A] rounded-xl"
                  aria-label="Send reply"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="mt-6 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Your name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Business / Trade name</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Primary category</label>
              <select
                value={primaryCategoryId}
                onChange={(e) => {
                  setPrimaryCategoryId(e.target.value);
                  setSubcategories([]);
                }}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Availability</label>
              <select
                value={availabilityStatus}
                onChange={(e) =>
                  setAvailabilityStatus(e.target.value as ProviderProfile['availabilityStatus'])
                }
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                <option value="available">Available</option>
                <option value="by_appointment">By appointment</option>
                <option value="busy">Busy</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Short headline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Licensed residential & commercial electrician"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Professional description</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
          </div>

          {selectedCatObj && (
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1.5">Services offered</label>
              <div className="flex flex-wrap gap-1.5">
                {selectedCatObj.subcategories.map((sub) => {
                  const active = subcategories.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() =>
                        setSubcategories((prev) =>
                          prev.includes(sub) ? prev.filter((s) => s !== sub) : [...prev, sub]
                        )
                      }
                      className={`px-3 py-1 text-xs rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] border-[#0A0A0A] dark:border-[#A3E600] font-semibold'
                          : 'bg-white dark:bg-[#18181D] text-neutral-700 dark:text-zinc-300 border-neutral-200 dark:border-white/[0.1]'
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Starting price (LKR)</label>
              <input
                type="number"
                value={startingPriceLkr}
                onChange={(e) => setStartingPriceLkr(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Pricing unit</label>
              <select
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value as ProviderProfile['priceUnit'])}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                <option value="per visit">per visit</option>
                <option value="per hour">per hour</option>
                <option value="per day">per day</option>
                <option value="per project">per project</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Years experience</label>
              <input
                type="number"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Base district</label>
              <select
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  const found = SRI_LANKA_DISTRICTS.find((d) => d.name === e.target.value);
                  if (found && found.cities[0]) setCity(found.cities[0]);
                }}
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
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Base city / area</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              >
                {distObj.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Working hours</label>
              <input
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                Skills (comma separated)
              </label>
              <input
                type="text"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="Wiring, Fault Diagnostics, Solar Inverters"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Contact phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1.5">
              Service coverage districts
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 border border-neutral-200 dark:border-white/[0.1] rounded-xl bg-neutral-50/50 dark:bg-[#18181D]">
              {SRI_LANKA_DISTRICTS.map((d) => {
                const active = coverageDistricts.includes(d.name);
                return (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() =>
                      setCoverageDistricts((prev) =>
                        prev.includes(d.name) ? prev.filter((x) => x !== d.name) : [...prev, d.name]
                      )
                    }
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                      active
                        ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] font-semibold'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-zinc-300'
                    }`}
                  >
                    {d.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Profile Photo & Portfolio */}
          <div className="pt-4 border-t border-neutral-200 dark:border-white/[0.08] space-y-4">
            <div className="flex items-center gap-4">
              {profilePhoto && (
                <img
                  src={profilePhoto}
                  alt="Profile preview"
                  className="w-14 h-14 rounded-xl object-cover border border-neutral-200 dark:border-white/[0.1]"
                />
              )}
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0A0A0A] dark:text-neutral-200 border border-neutral-200 dark:border-white/[0.1] rounded-lg cursor-pointer hover:border-[#0A0A0A] dark:hover:border-neutral-500">
                <ImagePlus className="w-4 h-4" />
                <span>Upload profile photo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleProfilePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] mb-2">Previous work portfolio</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
                <input
                  type="text"
                  value={newWorkTitle}
                  onChange={(e) => setNewWorkTitle(e.target.value)}
                  placeholder="Project title"
                  className="px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg"
                />
                <input
                  type="text"
                  value={newWorkCaption}
                  onChange={(e) => setNewWorkCaption(e.target.value)}
                  placeholder="Short caption"
                  className="px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg"
                />
                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0A0A0A] dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Add work photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleAddPortfolioPhoto}
                    className="hidden"
                  />
                </label>
              </div>
              {portfolio.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {portfolio.map((item) => (
                    <div key={item.id} className="relative border border-neutral-200 dark:border-white/[0.1] rounded-xl overflow-hidden bg-neutral-50 dark:bg-[#18181D]">
                      <img src={item.imageUrl} alt={item.title} className="w-full h-24 object-cover" />
                      <p className="p-2 text-[11px] font-medium text-[#0A0A0A] dark:text-neutral-200 truncate">{item.title}</p>
                      <button
                        type="button"
                        onClick={() => setPortfolio((prev) => prev.filter((p) => p.id !== item.id))}
                        className="absolute top-1 right-1 p-1 bg-black/70 text-white rounded"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-6 py-2.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-xl"
            >
              Save Provider Profile
            </button>
          </div>
        </form>
      )}

      {/* Quotation Modal */}
      {quoteModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-md my-auto p-6">
            <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
              Send quotation for {quoteModalReq.title}
            </h3>
            <form onSubmit={handleSendQuotation} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Amount (LKR)</label>
                <input
                  type="number"
                  required
                  min={100}
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Estimated duration</label>
                <input
                  type="text"
                  value={quoteDuration}
                  onChange={(e) => setQuoteDuration(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Price breakdown / notes</label>
                <textarea
                  required
                  rows={3}
                  value={quoteBreakdown}
                  onChange={(e) => setQuoteBreakdown(e.target.value)}
                  placeholder="Includes site inspection, labour, and testing..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuoteModalReq(null)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                >
                  Send Quotation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Propose Alternative Time Modal */}
      {altModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-md my-auto p-6">
            <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">Suggest alternative time</h3>
            <form onSubmit={handleProposeAlternative} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={altDate}
                  onChange={(e) => setAltDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Time window</label>
                <select
                  value={altTime}
                  onChange={(e) => setAltTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                >
                  <option value="Morning (8:00 AM – 12:00 PM)">Morning (8:00 AM – 12:00 PM)</option>
                  <option value="Afternoon (12:00 PM – 4:00 PM)">Afternoon (12:00 PM – 4:00 PM)</option>
                  <option value="Evening (4:00 PM – 7:00 PM)">Evening (4:00 PM – 7:00 PM)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Note</label>
                <input
                  type="text"
                  value={altNote}
                  onChange={(e) => setAltNote(e.target.value)}
                  placeholder="Optional message to customer"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAltModalReq(null)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#A3E600] hover:bg-neutral-800 dark:hover:bg-[#95D600] rounded-lg"
                >
                  Send Suggestion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
