import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  ExternalLink,
  Heart,
  HelpCircle,
  ImagePlus,
  KeyRound,
  MapPin,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  BookingMessage,
  CustomerPreferences,
  NotificationItem,
  PublicUser,
  SavedAddress,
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
  onUnblockProvider: (providerId: string) => void;
  onOpenSupport: () => void;
  onBecomeProvider: () => void;
}

const DEFAULT_PREFS: CustomerPreferences = {
  preferredContact: 'in_app_chat',
  defaultTimeWindow: 'Morning (8:00 AM – 12:00 PM)',
  notifyQuotes: true,
  notifyMessages: true,
  notifyPromotions: true,
};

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
  onUnblockProvider,
  onOpenSupport,
  onBecomeProvider,
}: CustomerDashboardProps) {
  const [tab, setTab] = useState<'bookings' | 'messages' | 'favorites' | 'notifications' | 'profile'>(initialTab);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'active' | 'confirmed' | 'completed' | 'closed'>('all');
  const [messages, setMessages] = useState<BookingMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<ServiceRequest | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Messaging state
  const [activeProviderId, setActiveProviderId] = useState<string>(initialMessageProvider?.id || '');
  const [mobileChatOpen, setMobileChatOpen] = useState(Boolean(initialMessageProvider));
  const [msgText, setMsgText] = useState('');
  const [msgImage, setMsgImage] = useState<string | undefined>(undefined);

  // Profile & Personal Settings state
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email || '');
  const [phone, setPhone] = useState(user.phone);
  const [district, setDistrict] = useState(user.district);
  const [city, setCity] = useState(user.city);

  // Mobile OTP verification state
  const [phoneOtpStep, setPhoneOtpStep] = useState<'idle' | 'sent'>('idle');
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneOtpPreview, setPhoneOtpPreview] = useState<string | undefined>(undefined);
  const [phoneOtpBusy, setPhoneOtpBusy] = useState(false);

  // Saved Addresses state
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(user.savedAddresses || []);
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrDistrict, setNewAddrDistrict] = useState(user.district || 'Colombo');
  const [newAddrCity, setNewAddrCity] = useState(user.city || 'Colombo 05 (Havelock Town)');
  const [newAddrNote, setNewAddrNote] = useState('');

  // Customer Preferences state
  const [preferences, setPreferences] = useState<CustomerPreferences>(user.preferences || DEFAULT_PREFS);

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setName(user.name);
    setEmail(user.email || '');
    setPhone(user.phone);
    setDistrict(user.district);
    setCity(user.city);
    setSavedAddresses(user.savedAddresses || []);
    setPreferences(user.preferences || DEFAULT_PREFS);
  }, [user]);

  useEffect(() => {
    if (initialMessageProvider) {
      setActiveProviderId(initialMessageProvider.id);
      setMobileChatOpen(true);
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

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      const res = await apiRequest<{ user: PublicUser }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: dataUrl }),
      });
      onUpdateUser(res.user);
      setFeedback('Profile photo updated.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update photo');
    }
    e.target.value = '';
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, email, phone, district, city }),
      });
      onUpdateUser(res.user);
      setFeedback('Account details saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save profile');
    }
  }

  async function handleRequestPhoneOtp() {
    setFeedback(null);
    setPhoneOtpBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        deliveryMode: 'sms' | 'preview';
        previewOtp?: string;
        maskedPhone: string;
      }>('/api/account/phone-otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setPhoneOtpStep('sent');
      setPhoneOtpPreview(res.previewOtp);
      setFeedback(
        res.deliveryMode === 'sms'
          ? `Verification OTP sent via SMS to ${res.maskedPhone}.`
          : `Verification OTP generated for ${res.maskedPhone}. Enter the 6-digit code below.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to request OTP');
    } finally {
      setPhoneOtpBusy(false);
    }
  }

  async function handleVerifyPhoneOtp(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setPhoneOtpBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/account/phone-otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, otp: phoneOtpCode }),
      });
      onUpdateUser(res.user);
      setPhoneOtpStep('idle');
      setPhoneOtpCode('');
      setPhoneOtpPreview(undefined);
      setFeedback('Mobile number verified with OTP.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setPhoneOtpBusy(false);
    }
  }

  async function persistSavedAddresses(nextList: SavedAddress[], successMessage: string) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ savedAddresses: nextList }),
      });
      onUpdateUser(res.user);
      setSavedAddresses(res.user.savedAddresses || nextList);
      setFeedback(successMessage);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update saved locations');
    }
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    const newItem: SavedAddress = {
      id: `addr-${Date.now().toString(36)}`,
      label: newAddrLabel.trim() || 'Location',
      district: newAddrDistrict,
      city: newAddrCity,
      addressNote: newAddrNote.trim(),
      isDefault: savedAddresses.length === 0,
    };
    const nextList = [...savedAddresses, newItem];
    await persistSavedAddresses(nextList, 'Saved service address added.');
    setAddrFormOpen(false);
    setNewAddrNote('');
  }

  async function handleSetDefaultAddress(id: string) {
    const nextList = savedAddresses.map((a) => ({ ...a, isDefault: a.id === id }));
    await persistSavedAddresses(nextList, 'Default service address updated.');
  }

  async function handleDeleteAddress(id: string) {
    const nextList = savedAddresses.filter((a) => a.id !== id);
    await persistSavedAddresses(nextList, 'Saved address removed.');
  }

  async function handleSavePreferences(nextPrefs: CustomerPreferences) {
    setPreferences(nextPrefs);
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: nextPrefs }),
      });
      onUpdateUser(res.user);
      setFeedback('Customer preferences saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save preferences');
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 6) {
      setFeedback('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFeedback('New password confirmation does not match.');
      return;
    }
    setPwLoading(true);
    try {
      await apiRequest('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setFeedback('Password updated securely.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update password');
    } finally {
      setPwLoading(false);
    }
  }

  async function handleClearSearchHistory() {
    setFeedback(null);
    try {
      await apiRequest('/api/account/search-history', { method: 'DELETE' });
      onUpdateUser({ ...user, recentSearches: [] });
      setFeedback('Search history cleared.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to clear search history');
    }
  }

  async function handleMarkNotificationsRead() {
    await apiRequest('/api/notifications/read', { method: 'PATCH', body: JSON.stringify({}) });
    onRefreshNotifications();
  }

  const savedProviders = allProviders.filter((p) => user.favorites.includes(p.id));
  const blockedProviders = allProviders.filter((p) => (user.blockedProviderIds || []).includes(p.id));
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
  const newAddrDistObj =
    SRI_LANKA_DISTRICTS.find((d) => d.name === newAddrDistrict) || SRI_LANKA_DISTRICTS[0];

  const activeCount = requests.filter((r) =>
    ['pending', 'quoted', 'alternative_proposed', 'accepted'].includes(r.status)
  ).length;
  const confirmedCount = requests.filter((r) => r.status === 'confirmed').length;
  const completedCount = requests.filter((r) => r.status === 'completed').length;

  const filteredRequests = requests.filter((r) => {
    if (bookingFilter === 'active') {
      return ['pending', 'quoted', 'alternative_proposed', 'accepted'].includes(r.status);
    }
    if (bookingFilter === 'confirmed') return r.status === 'confirmed';
    if (bookingFilter === 'completed') return r.status === 'completed';
    if (bookingFilter === 'closed') return ['cancelled', 'rejected'].includes(r.status);
    return true;
  });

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
          <button
            type="button"
            onClick={onOpenSupport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-zinc-200 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Help & Support</span>
          </button>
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
        {/* Sidebar Navigation (scrollable horizontal strip on mobile, vertical sidebar on desktop) */}
        <aside className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          {[
            { id: 'bookings', label: `Requests & Bookings (${requests.length})` },
            { id: 'messages', label: `Messages (${conversationProviderIds.length})` },
            { id: 'favorites', label: `Saved Providers (${savedProviders.length})` },
            { id: 'notifications', label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
            { id: 'profile', label: 'Account & Options' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`shrink-0 lg:w-full text-left px-3.5 lg:px-4 py-2.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] font-semibold'
                  : 'bg-white dark:bg-[#111114] lg:bg-transparent border border-neutral-200 dark:border-white/[0.08] lg:border-0 text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </aside>

        {/* Main Content Area */}
        <div className="lg:col-span-9 min-w-0">
          {feedback && (
            <div className="mb-4 px-4 py-3 text-xs font-medium bg-white dark:bg-[#111114] border border-neutral-300 dark:border-white/[0.1] rounded-xl text-[#0A0A0A] dark:text-[#F5F5F7] flex items-center justify-between gap-3">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-4">
              {/* Customer Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Active / Quoted', value: activeCount },
                  { label: 'Confirmed', value: confirmedCount },
                  { label: 'Completed', value: completedCount },
                  { label: 'Saved Pros', value: savedProviders.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4"
                  >
                    <p className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">{stat.label}</p>
                    <p className="font-mono font-bold text-xl text-[#0A0A0A] dark:text-[#A3E600] mt-1 tabular-nums">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {[
                  { id: 'all', label: `All (${requests.length})` },
                  { id: 'active', label: `Pending / Quoted (${activeCount})` },
                  { id: 'confirmed', label: `Confirmed (${confirmedCount})` },
                  { id: 'completed', label: `Completed (${completedCount})` },
                  {
                    id: 'closed',
                    label: `Cancelled (${requests.filter((r) => ['cancelled', 'rejected'].includes(r.status)).length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBookingFilter(f.id as typeof bookingFilter)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      bookingFilter === f.id
                        ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] border-[#0A0A0A] dark:border-[#A3E600] font-semibold'
                        : 'bg-white dark:bg-[#111114] text-neutral-600 dark:text-zinc-300 border-neutral-200 dark:border-white/[0.08]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="h-32 bg-neutral-100 dark:bg-neutral-800 rounded-2xl animate-pulse" />
              ) : filteredRequests.length === 0 ? (
                <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-10 text-center">
                  <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                    {requests.length === 0 ? 'No service requests yet' : 'No requests match this filter'}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
                    {requests.length === 0
                      ? 'Search for an electrician, photographer, mechanic, or other specialist to send your first request.'
                      : 'Switch filter tabs above to view your other bookings.'}
                  </p>
                </div>
              ) : (
                filteredRequests.map((req) => {
                  const providerObj = allProviders.find((p) => p.id === req.providerId);
                  return (
                    <div
                      key={req.id}
                      className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-zinc-400">
                            <span className="font-mono tabular-nums text-[#0A0A0A] dark:text-neutral-200 font-medium">
                              {req.id}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{req.subcategory}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#3F6212] dark:text-[#A3E600]">
                              {statusLabel[req.status]}
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] mt-1">
                            {req.title}
                          </h3>
                          <p className="text-xs text-neutral-600 dark:text-zinc-400 mt-0.5">
                            Provider:{' '}
                            <span className="font-medium text-[#0A0A0A] dark:text-neutral-200">
                              {req.providerName}
                            </span>{' '}
                            · {req.city}, {req.district} · {req.preferredDate} ({req.preferredTime})
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {providerObj && (
                            <button
                              type="button"
                              onClick={() => onViewProfile(providerObj)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-[#0A0A0A] dark:hover:border-neutral-500"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Profile</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProviderId(req.providerId);
                              setMobileChatOpen(true);
                              setTab('messages');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-neutral-200 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-[#0A0A0A] dark:hover:border-neutral-500"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Message</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-sm text-neutral-700 dark:text-zinc-300 leading-relaxed">
                        {req.description}
                      </p>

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
                          <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-1.5">
                            {req.quotation.breakdown}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-zinc-400 mt-1">
                            Estimated duration: {req.quotation.estimatedDuration} · Valid until{' '}
                            {req.quotation.validUntil}
                          </p>
                        </div>
                      )}

                      {req.proposedAlternative && req.status === 'alternative_proposed' && (
                        <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-xl p-4">
                          <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                            Alternative slot suggested: {req.proposedAlternative.date} (
                            {req.proposedAlternative.time})
                          </p>
                          {req.proposedAlternative.note && (
                            <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-1">
                              {req.proposedAlternative.note}
                            </p>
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
                        {['completed', 'cancelled', 'rejected'].includes(req.status) && providerObj && (
                          <button
                            type="button"
                            onClick={() => onRequestService(providerObj)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600] border border-neutral-200 dark:border-white/[0.12] rounded-lg hover:border-[#0A0A0A] dark:hover:border-[#A3E600]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Book Again</span>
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
                  );
                })
              )}
            </div>
          )}

          {tab === 'messages' && (
            <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
              <div
                className={`md:col-span-4 border-b md:border-b-0 md:border-r border-neutral-200 dark:border-white/[0.08] p-3 space-y-1 ${
                  mobileChatOpen && activeProviderId ? 'hidden md:block' : 'block'
                }`}
              >
                <p className="px-2 py-1.5 text-xs font-semibold text-neutral-500 dark:text-zinc-400">
                  Conversations
                </p>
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
                        onClick={() => {
                          setActiveProviderId(pid);
                          setMobileChatOpen(true);
                        }}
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

              <div
                className={`md:col-span-8 flex flex-col justify-between p-4 ${
                  !mobileChatOpen && activeProviderId ? 'hidden md:flex' : 'flex'
                }`}
              >
                {activeProviderId && (
                  <div className="md:hidden pb-2.5 mb-2.5 border-b border-neutral-100 dark:border-white/[0.08] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileChatOpen(false)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All chats</span>
                    </button>
                    <span className="text-xs font-medium text-neutral-500 dark:text-zinc-400 truncate">
                      {allProviders.find((p) => p.id === activeProviderId)?.businessName || ''}
                    </span>
                  </div>
                )}

                <div className="space-y-3 overflow-y-auto ios-scroll max-h-[340px] pr-1">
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
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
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
                  <form
                    onSubmit={handleSendMessage}
                    className="pt-3 mt-3 border-t border-neutral-100 dark:border-white/[0.08] space-y-2"
                  >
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
                      <label className="p-2.5 border border-neutral-200 dark:border-white/[0.1] rounded-xl text-neutral-600 dark:text-zinc-300 hover:text-[#0A0A0A] dark:hover:text-white cursor-pointer shrink-0">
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
                        className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-xl focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                      />
                      <button
                        type="submit"
                        className="p-2.5 bg-[#A3E600] text-[#0A0A0A] rounded-xl hover:bg-[#95D600] shrink-0"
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
            <div className="space-y-6">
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

              {blockedProviders.length > 0 && (
                <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-neutral-500 dark:text-zinc-400" />
                    <h3 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">
                      Hidden / Blocked Providers ({blockedProviders.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-neutral-100 dark:divide-white/[0.06]">
                    {blockedProviders.map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                            {p.businessName || p.displayName}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                            {p.city}, {p.district}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUnblockProvider(p.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600] border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-[#0A0A0A] dark:hover:border-[#A3E600] shrink-0"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-white/[0.08]">
                <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                  Notifications
                </h2>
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
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-2">
                    You have no notifications yet.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-white/[0.06]">
                  {notifications.map((n) => (
                    <div key={n.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                          {!n.read && (
                            <span className="text-[#65A30D] dark:text-[#A3E600] mr-1.5">●</span>
                          )}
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
              {/* 1. Personal Details & Avatar */}
              <form
                onSubmit={handleSaveProfile}
                className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="w-12 h-12 rounded-2xl object-cover border border-neutral-200 dark:border-white/[0.1]"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] font-display font-bold text-base flex items-center justify-center shrink-0">
                        {user.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                        Personal details
                      </h2>
                      <label className="inline-flex items-center gap-1 text-xs font-medium text-[#3F6212] dark:text-[#A3E600] hover:underline cursor-pointer mt-0.5">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Change photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {user.email && (
                      <span className="inline-flex items-center gap-1 text-[#3F6212] dark:text-[#A3E600]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#65A30D] dark:text-[#A3E600]" />
                        Email saved
                      </span>
                    )}
                    {user.phoneVerified ? (
                      <span className="inline-flex items-center gap-1 text-[#3F6212] dark:text-[#A3E600] font-semibold">
                        <UserCheck className="w-3.5 h-3.5 text-[#65A30D] dark:text-[#A3E600]" />
                        Mobile OTP verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={phoneOtpBusy}
                        onClick={handleRequestPhoneOtp}
                        className="px-2.5 py-1 text-xs font-semibold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-lg transition-colors"
                      >
                        {phoneOtpBusy ? 'Sending...' : 'Verify mobile via OTP'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline 6-digit Mobile OTP verification box */}
                {phoneOtpStep === 'sent' && !user.phoneVerified && (
                  <div className="p-4 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] space-y-3">
                    {phoneOtpPreview && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-neutral-600 dark:text-zinc-300">
                          Verification OTP:{' '}
                          <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#A3E600]">
                            {phoneOtpPreview}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPhoneOtpCode(phoneOtpPreview)}
                          className="px-2 py-0.5 text-[11px] font-semibold bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] rounded-md"
                        >
                          Fill code
                        </button>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={phoneOtpCode}
                        onChange={(e) => setPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit OTP"
                        className="flex-1 min-w-[160px] px-3 py-2 text-sm font-mono tracking-widest bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={phoneOtpBusy || phoneOtpCode.length !== 6}
                        onClick={handleVerifyPhoneOtp}
                        className="px-4 py-2 text-xs font-semibold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-lg disabled:opacity-60"
                      >
                        Verify OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhoneOtpStep('idle')}
                        className="px-3 py-2 text-xs font-medium text-neutral-500 hover:text-[#0A0A0A] dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Full name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Mobile number
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Email address (optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="kasun@example.lk"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                        District
                      </label>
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
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                        City / Area
                      </label>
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
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                  >
                    Save Details
                  </button>
                </div>
              </form>

              {/* 2. Saved Service Locations */}
              <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600]" />
                      <span>Saved service addresses</span>
                    </h2>
                    <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                      Quick-fill Home, Office, or family locations when booking services.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddrFormOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#A3E600] border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-[#0A0A0A] dark:hover:border-[#A3E600] shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Address</span>
                  </button>
                </div>

                {addrFormOpen && (
                  <form
                    onSubmit={handleAddAddress}
                    className="p-4 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={newAddrLabel}
                        onChange={(e) => setNewAddrLabel(e.target.value)}
                        placeholder="Label (e.g. Home, Office)"
                        className="px-3 py-2 text-sm bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                      />
                      <select
                        value={newAddrDistrict}
                        onChange={(e) => {
                          setNewAddrDistrict(e.target.value);
                          const d = SRI_LANKA_DISTRICTS.find((x) => x.name === e.target.value);
                          if (d && d.cities[0]) setNewAddrCity(d.cities[0]);
                        }}
                        className="px-3 py-2 text-sm bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                      >
                        {SRI_LANKA_DISTRICTS.map((d) => (
                          <option key={d.name} value={d.name}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newAddrCity}
                        onChange={(e) => setNewAddrCity(e.target.value)}
                        className="px-3 py-2 text-sm bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                      >
                        {newAddrDistObj.cities.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={newAddrNote}
                      onChange={(e) => setNewAddrNote(e.target.value)}
                      placeholder="Street / Landmark note (e.g. No. 42, Temple Road, 2nd floor)"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddrFormOpen(false)}
                        className="px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-zinc-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 text-xs font-semibold text-[#050507] bg-[#A3E600] rounded-lg"
                      >
                        Save Location
                      </button>
                    </div>
                  </form>
                )}

                {savedAddresses.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-zinc-400">
                    No saved locations yet. Add your Home or Work address for faster service requests.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {savedAddresses.map((addr) => (
                      <div
                        key={addr.id}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2 ${
                          addr.isDefault
                            ? 'border-[#65A30D] dark:border-[#A3E600] bg-[#A3E600]/8 dark:bg-[#A3E600]/5'
                            : 'border-neutral-200 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#18181D]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#F5F5F7]">
                              {addr.label}
                            </span>
                            {addr.isDefault && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#A3E600] text-[#050507]">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-1">
                            {addr.city}, {addr.district}
                          </p>
                          {addr.addressNote && (
                            <p className="text-[11px] text-neutral-500 dark:text-zinc-400 mt-0.5">
                              {addr.addressNote}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          {!addr.isDefault && (
                            <button
                              type="button"
                              onClick={() => handleSetDefaultAddress(addr.id)}
                              className="text-[11px] font-semibold text-[#3F6212] dark:text-[#A3E600] hover:underline"
                            >
                              Set default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            aria-label={`Remove ${addr.label}`}
                            className="p-1 text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Customer Booking & Contact Preferences */}
              <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                    Booking & notification preferences
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                    Customize how providers reach you and your default visit schedule.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Preferred contact method
                    </label>
                    <select
                      value={preferences.preferredContact}
                      onChange={(e) =>
                        handleSavePreferences({
                          ...preferences,
                          preferredContact: e.target.value as CustomerPreferences['preferredContact'],
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7]"
                    >
                      <option value="in_app_chat">In-app chat</option>
                      <option value="phone_call">Direct phone call</option>
                      <option value="whatsapp">WhatsApp</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Default preferred time window
                    </label>
                    <select
                      value={preferences.defaultTimeWindow}
                      onChange={(e) =>
                        handleSavePreferences({
                          ...preferences,
                          defaultTimeWindow: e.target.value as CustomerPreferences['defaultTimeWindow'],
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7]"
                    >
                      <option value="Morning (8:00 AM – 12:00 PM)">Morning (8:00 AM – 12:00 PM)</option>
                      <option value="Afternoon (12:00 PM – 4:00 PM)">Afternoon (12:00 PM – 4:00 PM)</option>
                      <option value="Evening (4:00 PM – 7:00 PM)">Evening (4:00 PM – 7:00 PM)</option>
                      <option value="Flexible / Any time">Flexible / Any time</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  {[
                    { key: 'notifyQuotes', label: 'Quotation & booking alerts' },
                    { key: 'notifyMessages', label: 'Direct message alerts' },
                    { key: 'notifyPromotions', label: 'Service updates & tips' },
                  ].map((item) => {
                    const checked = preferences[item.key as keyof CustomerPreferences] as boolean;
                    return (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#18181D] cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#0A0A0A] dark:text-zinc-200">
                          {item.label}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            handleSavePreferences({
                              ...preferences,
                              [item.key]: e.target.checked,
                            })
                          }
                          className="accent-[#65A30D] w-4 h-4 rounded"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 4. Password & Security */}
              <form
                onSubmit={handleChangePassword}
                className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600]" />
                  <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                    Password & security
                  </h2>
                </div>
                <p className="text-xs text-neutral-500 dark:text-zinc-400">
                  Update your password below, or use <span className="font-semibold">Forgot password?</span> on the sign-in screen anytime with mobile OTP.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Current password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      New password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Confirm new password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={pwLoading}
                    className="px-4 py-2 text-xs font-semibold text-white dark:text-[#050507] bg-[#0A0A0A] dark:bg-[#A3E600] hover:bg-neutral-800 dark:hover:bg-[#95D600] rounded-lg disabled:opacity-60"
                  >
                    {pwLoading ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>

              {/* 5. Previous Searches & Clear History */}
              {user.recentSearches.length > 0 && (
                <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">
                      Previous searches
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-zinc-300 mt-1">
                      {user.recentSearches.join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSearchHistory}
                    className="px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0 self-start sm:self-center"
                  >
                    Clear History
                  </button>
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
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1.5">
                  Your rating
                </label>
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
                          star <= reviewRating
                            ? 'fill-[#A3E600] text-[#65A30D] dark:text-[#A3E600]'
                            : 'text-neutral-300 dark:text-neutral-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                  Your review
                </label>
                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share punctuality, workmanship, and pricing clarity..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-zinc-300 border border-neutral-200 dark:border-white/[0.1] rounded-lg hover:border-neutral-400 dark:hover:border-neutral-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
                >
                  Publish Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
