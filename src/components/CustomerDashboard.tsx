import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Heart,
  ImagePlus,
  MessageSquare,
  Send,
  Star,
  UserCheck,
} from 'lucide-react';
import type {
  BookingMessage,
  NotificationItem,
  PublicUser,
  ServiceRequest,
} from '../../shared/types.ts';
import { SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { apiRequest, formatLkr, readImageFileAsDataUrl } from '../lib/api.ts';
import { ProviderCard, type ProviderCardData } from './ProviderCard.tsx';

interface CustomerDashboardProps {
  user: PublicUser;
  allProviders: ProviderCardData[];
  notifications: NotificationItem[];
  initialTab?: 'bookings' | 'messages' | 'favorites' | 'notifications' | 'profile';
  initialMessageProvider?: ProviderCardData | null;
  onUpdateUser: (user: PublicUser) => void;
  onRefreshNotifications: () => void;
  onViewProfile: (provider: ProviderCardData) => void;
  onRequestService: (provider: ProviderCardData) => void;
  onToggleFavorite: (providerId: string) => void;
  onBecomeProvider: () => void;
}

export function CustomerDashboard({
  user,
  allProviders,
  notifications,
  initialTab = 'bookings',
  initialMessageProvider = null,
  onUpdateUser,
  onRefreshNotifications,
  onViewProfile,
  onRequestService,
  onToggleFavorite,
  onBecomeProvider,
}: CustomerDashboardProps) {
  const [tab, setTab] = useState<'bookings' | 'messages' | 'favorites' | 'notifications' | 'profile'>(initialTab);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [messages, setMessages] = useState<BookingMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<ServiceRequest | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Messaging state
  const [activeProviderId, setActiveProviderId] = useState<string>(initialMessageProvider?.id || '');
  const [msgText, setMsgText] = useState('');
  const [msgImage, setMsgImage] = useState<string | undefined>(undefined);

  // Profile state
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [district, setDistrict] = useState(user.district);
  const [city, setCity] = useState(user.city);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialMessageProvider) {
      setActiveProviderId(initialMessageProvider.id);
      setTab('messages');
    }
  }, [initialMessageProvider]);

  async function loadData() {
    setLoading(true);
    try {
      const [reqRes, msgRes] = await Promise.all([
        apiRequest<{ requests: ServiceRequest[] }>('/api/requests'),
        apiRequest<{ messages: BookingMessage[] }>('/api/messages'),
      ]);
      setRequests(reqRes.requests.filter((r) => r.customerId === user.id));
      setMessages(msgRes.messages);
      if (!activeProviderId && msgRes.messages.length > 0) {
        setActiveProviderId(msgRes.messages[0].providerId);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [user.id]);

  async function handleCustomerAction(requestId: string, action: 'confirm' | 'complete' | 'cancel') {
    setFeedback(null);
    try {
      const res = await apiRequest<{ request: ServiceRequest }>(
        `/api/requests/${requestId}/customer-action`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action }),
        }
      );
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request : r)));
      setFeedback(
        action === 'confirm'
          ? 'Booking confirmed.'
          : action === 'complete'
            ? 'Marked completed. You can now submit a verified review.'
            : 'Service request cancelled.'
      );
      onRefreshNotifications();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          requestId: reviewTarget.id,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      setFeedback('Thank you! Your verified review has been published.');
      setReviewTarget(null);
      setReviewComment('');
      onRefreshNotifications();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to publish review');
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProviderId || (!msgText.trim() && !msgImage)) return;
    try {
      const res = await apiRequest<{ message: BookingMessage }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          providerId: activeProviderId,
          text: msgText,
          imageUrl: msgImage,
        }),
      });
      setMessages((prev) => [...prev, res.message]);
      setMsgText('');
      setMsgImage(undefined);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to send message');
    }
  }

  async function handleAttachMsgImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setMsgImage(dataUrl);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Invalid image');
    }
    e.target.value = '';
  }

  async function handleSaveProfile(e: React.FormEvent, verifyPhone = false) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, phone, district, city, verifyPhone }),
      });
      onUpdateUser(res.user);
      setFeedback(verifyPhone ? 'Mobile number verified and saved.' : 'Profile updated.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save profile');
    }
  }

  async function handleMarkNotificationsRead() {
    await apiRequest('/api/notifications/read', { method: 'PATCH', body: JSON.stringify({}) });
    onRefreshNotifications();
  }

  const savedProviders = allProviders.filter((p) => user.favorites.includes(p.id));
  const conversationProviderIds = Array.from(
    new Set([
      ...messages.map((m) => m.providerId),
      ...requests.map((r) => r.providerId),
      ...(activeProviderId ? [activeProviderId] : []),
    ])
  );
  const activeThreadMessages = messages.filter((m) => m.providerId === activeProviderId);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const distObj = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];

  const statusLabel: Record<ServiceRequest['status'], string> = {
    pending: 'Awaiting provider response',
    quoted: 'Quotation received',
    alternative_proposed: 'Alternative time suggested',
    accepted: 'Accepted — confirm booking',
    confirmed: 'Confirmed booking',
    completed: 'Completed',
    rejected: 'Declined',
    cancelled: 'Cancelled',
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-white/[0.08]">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
            Customer Dashboard
          </h1>
          <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
            {user.name} · {user.city}, {user.district}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.role === 'customer' && (
            <button
              type="button"
              onClick={onBecomeProvider}
              className="px-4 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#A3E600] hover:bg-neutral-800 dark:hover:bg-[#95D600] rounded-lg transition-colors whitespace-nowrap"
            >
              Become a Provider
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-1">
          {[
            { id: 'bookings', label: `Requests & Bookings (${requests.length})` },
            { id: 'messages', label: `Messages (${conversationProviderIds.length})` },
            { id: 'favorites', label: `Saved Providers (${savedProviders.length})` },
            { id: 'notifications', label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
            { id: 'profile', label: 'Account & Verification' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`w-full text-left px-4 py-2.5 text-xs font-medium rounded-xl transition-colors ${
                tab === item.id
                  ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] font-semibold'
                  : 'text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </aside>

        {/* Main Content Area */}
        <div className="lg:col-span-9">
          {feedback && (
            <div className="mb-4 px-4 py-3 text-xs font-medium bg-white dark:bg-[#111114] border border-neutral-300 dark:border-white/[0.1] rounded-xl text-[#0A0A0A] dark:text-[#F5F5F7] flex items-center justify-between">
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

          {tab === 'bookings' && (
            <div className="space-y-4">
              {loading ? (
                <div className="h-32 bg-neutral-100 dark:bg-neutral-800 rounded-2xl animate-pulse" />
              ) : requests.length === 0 ? (
                <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-10 text-center">
                  <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                    No service requests yet
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
                    Search for an electrician, photographer, mechanic, or other specialist to send your first request.
                  </p>
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-zinc-400">
                          <span className="font-mono tabular-nums text-[#0A0A0A] dark:text-neutral-200 font-medium">
                            {req.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{req.subcategory}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#0A0A0A] dark:text-[#A3E600]">
                            {statusLabel[req.status]}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] mt-1">
                          {req.title}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-zinc-400 mt-0.5">
                          Provider: <span className="font-medium text-[#0A0A0A] dark:text-neutral-200">{req.providerName}</span> ·{' '}
                          {req.city}, {req.district} · Preferred: {req.preferredDate} ({req.preferredTime})
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProviderId(req.providerId);
                            setTab('messages');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-neutral-200 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-[#0A0A0A] dark:hover:border-neutral-500"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Message</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-neutral-700 dark:text-zinc-300 leading-relaxed">{req.description}</p>

                    {req.referencePhotos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {req.referencePhotos.map((src, i) => (
                          <img
                            key={i}
                            src={src}
                            alt={`Attachment ${i + 1}`}
                            className="w-16 h-16 rounded-lg object-cover border border-neutral-200 dark:border-white/[0.1]"
                          />
                        ))}
                      </div>
                    )}

                    {req.quotation && (
                      <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-xl p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                            Provider Quotation
                          </span>
                          <span className="font-mono font-bold text-base text-[#0A0A0A] dark:text-[#A3E600] tabular-nums">
                            {formatLkr(req.quotation.amountLkr)}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-1.5">{req.quotation.breakdown}</p>
                        <p className="text-[11px] text-neutral-500 dark:text-zinc-400 mt-1">
                          Estimated duration: {req.quotation.estimatedDuration} · Valid until{' '}
                          {req.quotation.validUntil}
                        </p>
                      </div>
                    )}

                    {req.proposedAlternative && req.status === 'alternative_proposed' && (
                      <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-xl p-4">
                        <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                          Alternative slot suggested: {req.proposedAlternative.date} ({req.proposedAlternative.time})
                        </p>
                        {req.proposedAlternative.note && (
                          <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-1">{req.proposedAlternative.note}</p>
                        )}
                      </div>
                    )}

                    <div className="pt-2 border-t border-neutral-100 dark:border-white/[0.08] flex flex-wrap items-center justify-end gap-2">
                      {['quoted', 'accepted', 'alternative_proposed'].includes(req.status) && (
                        <button
                          type="button"
                          onClick={() => handleCustomerAction(req.id, 'confirm')}
                          className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                        >
                          Confirm Booking
                        </button>
                      )}
                      {req.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleCustomerAction(req.id, 'complete')}
                          className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                        >
                          Mark Service Completed
                        </button>
                      )}
                      {req.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => setReviewTarget(req)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-white rounded-lg"
                        >
                          <Star className="w-3.5 h-3.5 text-[#A3E600] dark:text-[#65A30D]" />
                          <span>Rate & Review</span>
                        </button>
                      )}
                      {!['completed', 'cancelled', 'rejected'].includes(req.status) && (
                        <button
                          type="button"
                          onClick={() => handleCustomerAction(req.id, 'cancel')}
                          className="px-3.5 py-2 text-xs font-medium text-neutral-600 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800"
                        >
                          Cancel Request
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'messages' && (
            <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
              <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-neutral-200 dark:border-white/[0.08] p-3 space-y-1">
                <p className="px-2 py-1.5 text-xs font-semibold text-neutral-500 dark:text-zinc-400">Conversations</p>
                {conversationProviderIds.length === 0 ? (
                  <p className="px-2 py-4 text-xs text-neutral-500 dark:text-zinc-400">
                    Message any service provider from their profile to start a conversation.
                  </p>
                ) : (
                  conversationProviderIds.map((pid) => {
                    const prov = allProviders.find((p) => p.id === pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setActiveProviderId(pid)}
                        className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-colors ${
                          activeProviderId === pid
                            ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] font-semibold'
                            : 'text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {prov ? prov.businessName || prov.displayName : pid}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="md:col-span-8 flex flex-col justify-between p-4">
                <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1">
                  {activeThreadMessages.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-zinc-400 py-8 text-center">
                      No messages yet in this conversation. Send a question or photo below.
                    </p>
                  ) : (
                    activeThreadMessages.map((m) => {
                      const mine = m.senderId === user.id;
                      return (
                        <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                              mine
                                ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-white dark:text-[#0A0A0A]'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-[#0A0A0A] dark:text-neutral-100'
                            }`}
                          >
                            <p className="font-semibold text-[11px] opacity-75 mb-0.5">{m.senderName}</p>
                            {m.text && <p>{m.text}</p>}
                            {m.imageUrl && (
                              <img
                                src={m.imageUrl}
                                alt="Shared attachment"
                                className="mt-2 rounded-lg max-h-40 object-cover"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {activeProviderId && (
                  <form onSubmit={handleSendMessage} className="pt-3 mt-3 border-t border-neutral-100 dark:border-white/[0.08] space-y-2">
                    {msgImage && (
                      <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-zinc-300">
                        <img src={msgImage} alt="Preview" className="w-10 h-10 rounded object-cover" />
                        <button
                          type="button"
                          onClick={() => setMsgImage(undefined)}
                          className="text-red-600 dark:text-red-400 hover:underline"
                        >
                          Remove image
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <label className="p-2.5 border border-neutral-200 dark:border-white/[0.1] rounded-xl text-neutral-600 dark:text-zinc-300 hover:text-[#0A0A0A] dark:hover:text-white cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleAttachMsgImage}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        value={msgText}
                        onChange={(e) => setMsgText(e.target.value)}
                        placeholder="Write a message..."
                        className="flex-1 px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-xl focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                      />
                      <button
                        type="submit"
                        className="p-2.5 bg-[#A3E600] text-[#0A0A0A] rounded-xl hover:bg-[#95D600]"
                        aria-label="Send message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {tab === 'favorites' && (
            <div className="space-y-4">
              {savedProviders.length === 0 ? (
                <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-10 text-center">
                  <Heart className="w-6 h-6 text-neutral-300 dark:text-neutral-600 mx-auto" />
                  <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] mt-2">
                    No saved providers yet
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
                    Click the heart icon on any provider card to bookmark them for later.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {savedProviders.map((p) => (
                    <ProviderCard
                      key={p.id}
                      provider={p}
                      isFavorite
                      onToggleFavorite={onToggleFavorite}
                      onViewProfile={onViewProfile}
                      onRequestService={onRequestService}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-white/[0.08]">
                <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">Notifications</h2>
                <button
                  type="button"
                  onClick={handleMarkNotificationsRead}
                  className="text-xs font-medium text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white"
                >
                  Mark all as read
                </button>
              </div>
              {notifications.length === 0 ? (
                <div className="py-10 text-center">
                  <Bell className="w-6 h-6 text-neutral-300 dark:text-neutral-600 mx-auto" />
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-2">You have no notifications yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-white/[0.06]">
                  {notifications.map((n) => (
                    <div key={n.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                          {!n.read && <span className="text-[#65A30D] dark:text-[#A3E600] mr-1.5">●</span>}
                          {n.title}
                        </p>
                        <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-0.5">{n.body}</p>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500 shrink-0">
                        {new Date(n.createdAt).toLocaleDateString('en-LK')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => handleSaveProfile(e, false)}
                className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">Personal settings</h2>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 text-[#3F6212] dark:text-[#A3E600]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#65A30D] dark:text-[#A3E600]" />
                      Email verified
                    </span>
                    {user.phoneVerified ? (
                      <span className="inline-flex items-center gap-1 text-[#3F6212] dark:text-[#A3E600]">
                        <UserCheck className="w-3.5 h-3.5 text-[#65A30D] dark:text-[#A3E600]" />
                        Phone verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleSaveProfile(e as unknown as React.FormEvent, true)}
                        className="text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600] underline"
                      >
                        Verify mobile number
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Full name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Mobile number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">District</label>
                    <select
                      value={district}
                      onChange={(e) => {
                        setDistrict(e.target.value);
                        const d = SRI_LANKA_DISTRICTS.find((x) => x.name === e.target.value);
                        if (d && d.cities[0]) setCity(d.cities[0]);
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
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">City / Area</label>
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
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                  >
                    Save Changes
                  </button>
                </div>
              </form>

              {user.recentSearches.length > 0 && (
                <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6">
                  <h3 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">Previous searches</h3>
                  <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-2">
                    {user.recentSearches.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Verified Review Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-md my-auto p-6">
            <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
              Review {reviewTarget.providerName}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
              Booking {reviewTarget.id} · {reviewTarget.title}
            </p>
            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1.5">Your rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= reviewRating ? 'fill-[#A3E600] text-[#65A30D] dark:text-[#A3E600]' : 'text-neutral-300 dark:text-neutral-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Written feedback</label>
                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="How was the punctuality, quality of work, and pricing?"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                >
                  Submit Verified Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
