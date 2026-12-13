import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  MapPin,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CategoryItem,
  HomepageConfig,
  PasswordSecurityEvent,
  PlatformAnnouncement,
  ProviderProfile,
  PublicUser,
  ReviewItem,
  ServiceRequest,
  SupportReport,
} from '../../shared/types.ts';
import { apiRequest, downloadAdminBuildKit, formatLkr } from '../lib/api.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface AdminOverview {
  stats: {
    totalUsers: number;
    totalCustomers: number;
    totalProviders: number;
    verifiedProviders: number;
    totalRequests: number;
    completedBookings: number;
    openReports: number;
  };
  users: PublicUser[];
  providers: ProviderProfile[];
  categories: CategoryItem[];
  requests: ServiceRequest[];
  reviews: ReviewItem[];
  reports: SupportReport[];
  announcements: PlatformAnnouncement[];
  homepageConfig: HomepageConfig;
}

interface AdminUserDetailsResponse {
  user: PublicUser;
  providerProfile: ProviderProfile | null;
  securityDetails: {
    algorithm: string;
    passwordUpdatedAt: string;
    lastPasswordMethod: PasswordSecurityEvent['method'];
    passwordHistory: PasswordSecurityEvent[];
    phoneVerified: boolean;
    emailVerified: boolean;
    suspended: boolean;
  };
  transactionSummary: {
    totalRequests: number;
    activeRequests: number;
    confirmedBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    totalQuotedLkr: number;
    completedValueLkr: number;
    messageCount: number;
    reviewCount: number;
  };
  transactions: ServiceRequest[];
  reviews: ReviewItem[];
  reports: SupportReport[];
}

interface AdminDashboardProps {
  onBootstrapRefresh: () => void;
}

const PASSWORD_METHOD_LABELS: Record<PasswordSecurityEvent['method'], string> = {
  registration: 'Account Registration',
  otp_reset: 'Mobile OTP Reset',
  self_change: 'User Self-Change',
  admin_reset: 'Admin Password Reset',
};

const REQUEST_STATUS_STYLES: Record<ServiceRequest['status'], string> = {
  pending: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  quoted: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60',
  alternative_proposed: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60',
  accepted: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  confirmed: 'bg-[#A3E600]/20 text-[#3F6212] dark:text-[#A3E600] border-[#65A30D]/40',
  completed: 'bg-neutral-900 dark:bg-[#A3E600] text-white dark:text-[#0A0A0A] border-neutral-900 dark:border-[#A3E600]',
  rejected: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60',
  cancelled: 'bg-neutral-100 dark:bg-white/[0.06] text-neutral-600 dark:text-zinc-400 border-neutral-200 dark:border-white/[0.1]',
};

function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AdminDashboard({ onBootstrapRefresh }: AdminDashboardProps) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<
    'overview' | 'providers' | 'customers' | 'categories' | 'bookings' | 'reports' | 'content'
  >('overview');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [downloadingKit, setDownloadingKit] = useState(false);

  // Account filter + Inspector modal state
  const [userSearch, setUserSearch] = useState('');
  const [inspectedUser, setInspectedUser] = useState<AdminUserDetailsResponse | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState<string | null>(null);
  const [customResetPassword, setCustomResetPassword] = useState('');
  const [showCustomResetPw, setShowCustomResetPw] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [issuedPasswordOnce, setIssuedPasswordOnce] = useState<string | null>(null);
  const [copiedIssuedPw, setCopiedIssuedPw] = useState(false);

  // Category creation
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatSubs, setNewCatSubs] = useState('');

  // Announcement creation
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');

  // Homepage editor
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroSubheadline, setHeroSubheadline] = useState('');
  const [freqSuggestions, setFreqSuggestions] = useState('');

  async function loadOverview() {
    try {
      const res = await apiRequest<AdminOverview>('/api/admin/overview');
      setData(res);
      setHeroHeadline(res.homepageConfig.heroHeadline);
      setHeroSubheadline(res.homepageConfig.heroSubheadline);
      setFreqSuggestions(res.homepageConfig.frequentlyRequested.join(', '));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load admin data');
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function openUserInspector(userId: string) {
    setInspectorLoading(true);
    setInspectorError(null);
    setIssuedPasswordOnce(null);
    setCustomResetPassword('');
    setCopiedIssuedPw(false);
    try {
      const details = await apiRequest<AdminUserDetailsResponse>(
        `/api/admin/users/${encodeURIComponent(userId)}/details`
      );
      setInspectedUser(details);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load account details');
    } finally {
      setInspectorLoading(false);
    }
  }

  async function handleAdminResetPassword(mode: 'custom' | 'generate') {
    if (!inspectedUser) return;
    if (mode === 'custom' && customResetPassword.length < 6) {
      setInspectorError('Password must be at least 6 characters.');
      return;
    }
    setResetLoading(true);
    setInspectorError(null);
    setCopiedIssuedPw(false);
    try {
      const res = await apiRequest<{ ok: boolean; assignedPassword: string; user: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(inspectedUser.user.id)}/reset-password`,
        {
          method: 'POST',
          body: JSON.stringify(
            mode === 'generate'
              ? { generate: true }
              : { newPassword: customResetPassword }
          ),
        }
      );
      setIssuedPasswordOnce(res.assignedPassword);
      setCustomResetPassword('');
      const refreshed = await apiRequest<AdminUserDetailsResponse>(
        `/api/admin/users/${encodeURIComponent(inspectedUser.user.id)}/details`
      );
      setInspectedUser(refreshed);
      await loadOverview();
    } catch (err) {
      setInspectorError(err instanceof Error ? err.message : 'Unable to reset user password');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleCopyIssuedPassword() {
    if (!issuedPasswordOnce) return;
    try {
      await navigator.clipboard.writeText(issuedPasswordOnce);
      setCopiedIssuedPw(true);
      setTimeout(() => setCopiedIssuedPw(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function updateProviderFlag(id: string, patch: Partial<ProviderProfile>) {
    await apiRequest(`/api/admin/providers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await loadOverview();
    onBootstrapRefresh();
  }

  async function toggleUserSuspend(id: string, suspended: boolean) {
    await apiRequest(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ suspended }),
    });
    await loadOverview();
    if (inspectedUser?.user.id === id) {
      const refreshed = await apiRequest<AdminUserDetailsResponse>(
        `/api/admin/users/${encodeURIComponent(id)}/details`
      );
      setInspectedUser(refreshed);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiRequest('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: newCatName,
        description: newCatDesc,
        subcategories: newCatSubs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        featured: true,
      }),
    });
    setNewCatName('');
    setNewCatDesc('');
    setNewCatSubs('');
    await loadOverview();
    onBootstrapRefresh();
    setFeedback('Service category added.');
  }

  async function handleDeleteCategory(id: string) {
    await apiRequest(`/api/admin/categories/${id}`, { method: 'DELETE' });
    await loadOverview();
    onBootstrapRefresh();
  }

  async function handleToggleReviewFlag(id: string, flagged: boolean) {
    await apiRequest(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ flagged }),
    });
    await loadOverview();
    onBootstrapRefresh();
  }

  async function handleUpdateReportStatus(id: string, status: SupportReport['status']) {
    await apiRequest(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadOverview();
  }

  async function handleCreateAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify({ title: annTitle, message: annMessage }),
    });
    setAnnTitle('');
    setAnnMessage('');
    await loadOverview();
    onBootstrapRefresh();
    setFeedback('Announcement published.');
  }

  async function handleToggleAnnouncement(id: string, active: boolean) {
    await apiRequest(`/api/admin/announcements/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    });
    await loadOverview();
    onBootstrapRefresh();
  }

  async function handleSaveHomepage(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/admin/homepage', {
      method: 'PATCH',
      body: JSON.stringify({
        heroHeadline,
        heroSubheadline,
        frequentlyRequested: freqSuggestions
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    await loadOverview();
    onBootstrapRefresh();
    setFeedback('Homepage content updated.');
  }

  const registeredUserIds = useMemo(
    () => new Set((data?.users || []).map((u) => u.id)),
    [data?.users]
  );

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter((u) =>
      [u.name, u.email, u.phone, u.district, u.city, u.role]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [data, userSearch]);

  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="h-40 bg-neutral-100 dark:bg-neutral-800 rounded-2xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-white/[0.08]">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
            tasco. Administration
          </h1>
          <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1">
            Marketplace verification, account security & transaction oversight, categories, and moderation.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'providers', label: 'Providers' },
            { id: 'customers', label: `Accounts (${data.users.length})` },
            { id: 'categories', label: 'Categories' },
            { id: 'bookings', label: 'Bookings & Reviews' },
            { id: 'reports', label: `Reports (${data.stats.openReports})` },
            { id: 'content', label: 'Content' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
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
        <div className="mt-4 px-4 py-2.5 text-xs font-medium bg-white dark:bg-[#111114] border border-neutral-300 dark:border-white/[0.1] rounded-xl text-[#0A0A0A] dark:text-[#F5F5F7] flex justify-between">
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

      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Providers', value: data.stats.totalProviders },
              { label: 'Verified Providers', value: data.stats.verifiedProviders },
              { label: 'Registered Accounts', value: data.stats.totalUsers },
              { label: 'Service Requests', value: data.stats.totalRequests },
              { label: 'Completed Bookings', value: data.stats.completedBookings },
              { label: 'Active Categories', value: data.categories.length },
              { label: 'Verified Reviews', value: data.reviews.length },
              { label: 'Open Safety Reports', value: data.stats.openReports },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5">
                <span className="text-xs text-neutral-500 dark:text-zinc-400">{kpi.label}</span>
                <p className="font-mono font-bold text-2xl text-[#0A0A0A] dark:text-[#F5F5F7] tabular-nums mt-1">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#A3E600]/15 text-[#3F6212] dark:text-[#A3E600] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">
                  Mobile App Build Kit
                </h2>
                <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                  Download <span className="font-mono text-[#0A0A0A] dark:text-zinc-200">tasco-android-kit.zip</span> for Android Studio / iOS builds. Visible to administrators only.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloadingKit}
                onClick={async () => {
                  setDownloadingKit(true);
                  try {
                    await downloadAdminBuildKit();
                  } catch (err) {
                    setFeedback(err instanceof Error ? err.message : 'Unable to download mobile build kit');
                  } finally {
                    setDownloadingKit(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingKit ? 'Downloading...' : 'Download tasco-android-kit.zip'}</span>
              </button>
              <PWAInstallButton variant="light" />
            </div>
          </div>
        </div>
      )}

      {tab === 'providers' && (
        <div className="mt-6 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-white/[0.08] text-neutral-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-medium">Business / Provider</th>
                <th className="py-3 px-4 font-medium">District</th>
                <th className="py-3 px-4 font-medium">Starting LKR</th>
                <th className="py-3 px-4 font-medium">Trust Controls</th>
                <th className="py-3 px-4 font-medium">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-neutral-700 dark:text-zinc-300">
              {data.providers.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{p.businessName}</p>
                    <p className="text-neutral-500 dark:text-zinc-400">{p.displayName} · {p.email || p.phone}</p>
                  </td>
                  <td className="py-3 px-4">{p.district}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0A0A0A] dark:text-neutral-200">{formatLkr(p.startingPriceLkr)}</td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateProviderFlag(p.id, { isVerified: !p.isVerified })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border ${
                          p.isVerified
                            ? 'bg-[#A3E600]/25 border-[#65A30D] text-[#3F6212] dark:text-[#A3E600] font-semibold'
                            : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{p.isVerified ? 'Verified' : 'Approve Verify'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateProviderFlag(p.id, { idVerified: !p.idVerified })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border ${
                          p.idVerified
                            ? 'bg-[#0A0A0A] dark:bg-[#A3E600] border-[#0A0A0A] dark:border-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] font-semibold'
                            : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>{p.idVerified ? 'ID Checked' : 'Mark ID'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateProviderFlag(p.id, { isFeatured: !p.isFeatured })}
                        className={`px-2.5 py-1 rounded-md border ${
                          p.isFeatured
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-[#0A0A0A] border-neutral-900 dark:border-white font-semibold'
                            : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300'
                        }`}
                      >
                        {p.isFeatured ? 'Featured' : 'Feature'}
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1.5">
                      {registeredUserIds.has(p.userId) && (
                        <button
                          type="button"
                          onClick={() => openUserInspector(p.userId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-white/[0.1] bg-neutral-50 dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] hover:border-[#0A0A0A] dark:hover:border-[#A3E600]"
                        >
                          <History className="w-3 h-3" />
                          <span>History & Security</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updateProviderFlag(p.id, { suspended: !p.suspended })}
                        className={`px-2.5 py-1 rounded-md border ${
                          p.suspended
                            ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-semibold'
                            : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300 hover:border-red-300 dark:hover:border-red-800'
                        }`}
                      >
                        {p.suspended ? 'Suspended (Restore)' : 'Suspend'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'customers' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search accounts by name, mobile number, email, district, or role..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-neutral-50 dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 rounded-xl focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <p className="text-xs text-neutral-500 dark:text-zinc-400 shrink-0">
              Showing <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{filteredUsers.length}</span> of {data.users.length} accounts
            </p>
          </div>

          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-white/[0.08] text-neutral-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-medium">Account</th>
                  <th className="py-3 px-4 font-medium">Role & Security</th>
                  <th className="py-3 px-4 font-medium">Location</th>
                  <th className="py-3 px-4 font-medium">Transactions</th>
                  <th className="py-3 px-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-neutral-700 dark:text-zinc-300">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-neutral-500 dark:text-zinc-400">
                      {data.users.length === 0
                        ? 'Registered customer and provider accounts will appear here.'
                        : 'No accounts matched your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const providerProfile = data.providers.find((p) => p.userId === u.id);
                    const userRequests = data.requests.filter(
                      (r) =>
                        r.customerId === u.id ||
                        (providerProfile ? r.providerId === providerProfile.id : false)
                    );
                    const quotedTotal = userRequests.reduce(
                      (sum, r) => sum + (r.quotation?.amountLkr || 0),
                      0
                    );
                    return (
                      <tr key={u.id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{u.name}</p>
                          <p className="text-neutral-500 dark:text-zinc-400">
                            {u.phone || 'No phone'} {u.email ? `· ${u.email}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="capitalize font-medium text-[#0A0A0A] dark:text-zinc-200">
                              {u.role}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-zinc-400">
                              {u.phoneVerified ? 'OTP Verified' : 'Phone unverified'} ·{' '}
                              {PASSWORD_METHOD_LABELS[u.lastPasswordMethod || 'registration']}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">{u.city}, {u.district}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                              {userRequests.length} {userRequests.length === 1 ? 'request' : 'requests'}
                            </span>
                            <span className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400">
                              {quotedTotal > 0 ? formatLkr(quotedTotal) : 'LKR 0'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openUserInspector(u.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-white/[0.12] bg-neutral-50 dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] font-medium hover:border-[#0A0A0A] dark:hover:border-[#A3E600]"
                            >
                              <History className="w-3 h-3" />
                              <span>History & Security</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleUserSuspend(u.id, !u.suspended)}
                              className={`px-2.5 py-1 rounded-md border ${
                                u.suspended
                                  ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                                  : 'border-neutral-200 dark:border-white/[0.1] text-neutral-700 dark:text-zinc-300'
                              }`}
                            >
                              {u.suspended ? 'Suspended (Restore)' : 'Suspend'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddCategory}
            className="lg:col-span-4 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-3 h-fit"
          >
            <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">Add service category</h2>
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Category name (e.g., Pet Care)"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
            <textarea
              rows={3}
              value={newCatSubs}
              onChange={(e) => setNewCatSubs(e.target.value)}
              placeholder="Subcategories (comma separated)"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Category</span>
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {data.categories.map((cat) => (
              <div
                key={cat.id}
                className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4 flex items-start justify-between gap-4"
              >
                <div>
                  <h3 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">{cat.name}</h3>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">{cat.description}</p>
                  <p className="text-xs text-neutral-700 dark:text-zinc-300 mt-2">{cat.subcategories.join(' · ')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id)}
                  aria-label={`Delete ${cat.name}`}
                  className="p-2 text-neutral-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5">
            <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7] mb-3">
              Service requests & bookings ({data.requests.length})
            </h2>
            {data.requests.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-zinc-400">No bookings recorded yet.</p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-xs">
                {data.requests.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{r.title}</p>
                      <p className="text-neutral-500 dark:text-zinc-400">
                        {r.customerName} → {r.providerName} · {r.district}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono capitalize text-[#0A0A0A] dark:text-[#A3E600] block">{r.status}</span>
                      {r.quotation?.amountLkr ? (
                        <span className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400">
                          {formatLkr(r.quotation.amountLkr)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5">
            <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7] mb-3">
              Review moderation ({data.reviews.length})
            </h2>
            <div className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-xs">
              {data.reviews.map((rev) => (
                <div key={rev.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                      {rev.customerName} · {rev.rating}/5 stars
                    </p>
                    <p className="text-neutral-600 dark:text-zinc-300 mt-0.5">{rev.comment}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleReviewFlag(rev.id, !rev.flagged)}
                    className={`px-2.5 py-1 rounded-md border shrink-0 ${
                      rev.flagged
                        ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                        : 'border-neutral-200 dark:border-white/[0.1] text-neutral-600 dark:text-zinc-300'
                    }`}
                  >
                    {rev.flagged ? 'Hidden (Restore)' : 'Flag / Hide'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="mt-6 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5">
          <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7] mb-3">
            Reported accounts & customer complaints
          </h2>
          {data.reports.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-zinc-400">No complaints or reports submitted.</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-xs">
              {data.reports.map((rep) => (
                <div key={rep.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                      {rep.targetName} · <span className="text-neutral-500 dark:text-zinc-400">{rep.reason}</span>
                    </p>
                    <p className="text-neutral-600 dark:text-zinc-300 mt-0.5">{rep.details}</p>
                    <p className="text-neutral-400 dark:text-neutral-500 mt-0.5">Submitted by {rep.reporterName}</p>
                  </div>
                  <select
                    value={rep.status}
                    onChange={(e) =>
                      handleUpdateReportStatus(rep.id, e.target.value as SupportReport['status'])
                    }
                    className="px-2.5 py-1.5 border border-neutral-200 dark:border-white/[0.1] rounded-lg bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7]"
                  >
                    <option value="open">Open</option>
                    <option value="investigating">Investigating</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'content' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveHomepage}
            className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">Homepage content</h2>
            <div>
              <label className="block text-xs text-neutral-600 dark:text-zinc-300 mb-1">Hero headline</label>
              <input
                type="text"
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 dark:text-zinc-300 mb-1">Hero subheadline</label>
              <textarea
                rows={2}
                value={heroSubheadline}
                onChange={(e) => setHeroSubheadline(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 dark:text-zinc-300 mb-1">
                Popular search suggestions (comma separated)
              </label>
              <textarea
                rows={2}
                value={freqSuggestions}
                onChange={(e) => setFreqSuggestions(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg"
            >
              Update Homepage
            </button>
          </form>

          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-5 space-y-4">
            <form onSubmit={handleCreateAnnouncement} className="space-y-3 pb-4 border-b border-neutral-100 dark:border-white/[0.08]">
              <h2 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">Platform announcements</h2>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement title"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
              <input
                type="text"
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Announcement message"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-lg"
              >
                Publish Announcement
              </button>
            </form>

            <div className="space-y-2 text-xs">
              {data.announcements.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 py-1.5">
                  <div>
                    <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{a.title}</p>
                    <p className="text-neutral-500 dark:text-zinc-400">{a.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAnnouncement(a.id, !a.active)}
                    className={`px-2.5 py-1 rounded-md border shrink-0 ${
                      a.active
                        ? 'border-[#65A30D] dark:border-[#A3E600] text-[#3F6212] dark:text-[#A3E600]'
                        : 'border-neutral-200 dark:border-white/[0.1] text-neutral-500 dark:text-zinc-400'
                    }`}
                  >
                    {a.active ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Account Inspector Modal: Password Security Details + Account Transaction History */}
      {(inspectorLoading || inspectedUser) && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 safe-modal-pt safe-modal-pb"
          role="dialog"
          aria-modal="true"
          aria-label="Account history and security details"
        >
          <div className="w-full max-w-4xl max-h-[90dvh] bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {inspectorLoading && !inspectedUser ? (
              <div className="p-8 space-y-4">
                <div className="h-6 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
                <div className="h-32 bg-neutral-100 dark:bg-neutral-800 rounded-xl animate-pulse" />
              </div>
            ) : inspectedUser ? (
              <>
                <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/[0.08] flex items-start justify-between gap-4 shrink-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-bold text-base sm:text-lg text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                        {inspectedUser.user.name}
                      </h2>
                      <span className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide rounded-md bg-neutral-100 dark:bg-[#18181D] text-neutral-700 dark:text-zinc-300">
                        {inspectedUser.user.role}
                      </span>
                      {inspectedUser.user.suspended && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                          Suspended
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-1 break-all">
                      {inspectedUser.user.phone || 'No mobile'} · {inspectedUser.user.email || 'No email'} ·{' '}
                      {inspectedUser.user.city}, {inspectedUser.user.district}
                    </p>
                    <p className="text-[11px] text-neutral-400 dark:text-zinc-500 mt-0.5">
                      Account ID: <span className="font-mono">{inspectedUser.user.id}</span> · Joined{' '}
                      {formatDateTime(inspectedUser.user.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleUserSuspend(inspectedUser.user.id, !inspectedUser.user.suspended)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                        inspectedUser.user.suspended
                          ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                          : 'border-neutral-200 dark:border-white/[0.1] text-neutral-700 dark:text-zinc-300 hover:border-red-300'
                      }`}
                    >
                      {inspectedUser.user.suspended ? 'Restore Account' : 'Suspend'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectedUser(null)}
                      aria-label="Close inspector"
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto ios-scroll p-5 space-y-6">
                  {/* Transaction KPI strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.07] rounded-xl p-3.5">
                      <span className="text-[11px] text-neutral-500 dark:text-zinc-400">Total Requests</span>
                      <p className="font-mono font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7] mt-0.5">
                        {inspectedUser.transactionSummary.totalRequests}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                        {inspectedUser.transactionSummary.activeRequests} active
                      </p>
                    </div>
                    <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.07] rounded-xl p-3.5">
                      <span className="text-[11px] text-neutral-500 dark:text-zinc-400">Completed Jobs</span>
                      <p className="font-mono font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7] mt-0.5">
                        {inspectedUser.transactionSummary.completedBookings}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                        {inspectedUser.transactionSummary.confirmedBookings} confirmed
                      </p>
                    </div>
                    <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.07] rounded-xl p-3.5">
                      <span className="text-[11px] text-neutral-500 dark:text-zinc-400">Total Quoted Value</span>
                      <p className="font-mono font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7] mt-0.5">
                        {formatLkr(inspectedUser.transactionSummary.totalQuotedLkr)}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-zinc-400">Across all quotes</p>
                    </div>
                    <div className="bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.07] rounded-xl p-3.5">
                      <span className="text-[11px] text-neutral-500 dark:text-zinc-400">Completed Value</span>
                      <p className="font-mono font-bold text-lg text-[#3F6212] dark:text-[#A3E600] mt-0.5">
                        {formatLkr(inspectedUser.transactionSummary.completedValueLkr)}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                        {inspectedUser.transactionSummary.messageCount} messages · {inspectedUser.transactionSummary.reviewCount} reviews
                      </p>
                    </div>
                  </div>

                  {/* Password & Security Section */}
                  <div className="border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-[#A3E600]/15 text-[#3F6212] dark:text-[#A3E600] flex items-center justify-center">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">
                            Password & Account Security Details
                          </h3>
                          <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                            Protection status, password update history, and admin recovery reset.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-md font-medium ${
                            inspectedUser.securityDetails.phoneVerified
                              ? 'bg-[#A3E600]/20 text-[#3F6212] dark:text-[#A3E600]'
                              : 'bg-neutral-100 dark:bg-[#18181D] text-neutral-500 dark:text-zinc-400'
                          }`}
                        >
                          {inspectedUser.securityDetails.phoneVerified ? 'Mobile OTP Verified' : 'Mobile Unverified'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-medium ${
                            inspectedUser.securityDetails.emailVerified
                              ? 'bg-[#A3E600]/20 text-[#3F6212] dark:text-[#A3E600]'
                              : 'bg-neutral-100 dark:bg-[#18181D] text-neutral-500 dark:text-zinc-400'
                          }`}
                        >
                          {inspectedUser.securityDetails.emailVerified ? 'Email Linked' : 'No Email'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.06] text-xs text-neutral-600 dark:text-zinc-300">
                      <Lock className="w-4 h-4 text-neutral-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                      <p>
                        Account passwords are stored with one-way salted encryption (<span className="font-mono text-[#0A0A0A] dark:text-zinc-100">{inspectedUser.securityDetails.algorithm}</span>) and cannot be read back in plain text. If a user forgets their password, you can issue a new password below.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl border border-neutral-200 dark:border-white/[0.07]">
                        <span className="text-[11px] text-neutral-500 dark:text-zinc-400">Last Password Change</span>
                        <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] mt-0.5">
                          {formatDateTime(inspectedUser.securityDetails.passwordUpdatedAt)}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl border border-neutral-200 dark:border-white/[0.07]">
                        <span className="text-[11px] text-neutral-500 dark:text-zinc-400">Last Password Method</span>
                        <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] mt-0.5">
                          {PASSWORD_METHOD_LABELS[inspectedUser.securityDetails.lastPasswordMethod]}
                        </p>
                      </div>
                    </div>

                    {/* Issue / Reset User Password Tool */}
                    <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] space-y-3">
                      <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                        Issue or Reset Password for {inspectedUser.user.name}
                      </p>
                      {inspectorError && (
                        <p className="text-xs text-red-600 dark:text-red-400">{inspectorError}</p>
                      )}
                      {issuedPasswordOnce && (
                        <div className="p-3 rounded-xl bg-[#A3E600]/15 border border-[#65A30D]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="text-xs">
                            <p className="font-semibold text-[#3F6212] dark:text-[#A3E600]">
                              New password assigned (shown once)
                            </p>
                            <p className="text-[#0A0A0A] dark:text-zinc-200 mt-0.5">
                              Share securely with customer:{' '}
                              <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.1]">
                                {issuedPasswordOnce}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyIssuedPassword}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0A0A0A] dark:bg-white text-white dark:text-[#0A0A0A] shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{copiedIssuedPw ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <input
                            type={showCustomResetPw ? 'text' : 'password'}
                            value={customResetPassword}
                            onChange={(e) => setCustomResetPassword(e.target.value)}
                            placeholder="Enter custom password (min 6 chars)"
                            className="w-full pl-3 pr-9 py-2 text-xs bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCustomResetPw((v) => !v)}
                            aria-label={showCustomResetPw ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white"
                          >
                            {showCustomResetPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={resetLoading}
                          onClick={() => handleAdminResetPassword('custom')}
                          className="px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50 rounded-lg whitespace-nowrap"
                        >
                          {resetLoading ? 'Saving...' : 'Set Password'}
                        </button>
                        <button
                          type="button"
                          disabled={resetLoading}
                          onClick={() => handleAdminResetPassword('generate')}
                          className="px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] disabled:opacity-50 rounded-lg whitespace-nowrap"
                        >
                          Generate Temp Password
                        </button>
                      </div>
                    </div>

                    {/* Password Security Event Log */}
                    <div>
                      <h4 className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] mb-2">
                        Password & Reset Event History ({inspectedUser.securityDetails.passwordHistory.length})
                      </h4>
                      <div className="divide-y divide-neutral-100 dark:divide-white/[0.06] border border-neutral-200 dark:border-white/[0.07] rounded-xl text-xs">
                        {inspectedUser.securityDetails.passwordHistory.map((ev) => (
                          <div key={ev.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <p className="font-medium text-[#0A0A0A] dark:text-[#F5F5F7]">
                                {PASSWORD_METHOD_LABELS[ev.method]}
                              </p>
                              <p className="text-[11px] text-neutral-500 dark:text-zinc-400">{ev.actorLabel}</p>
                            </div>
                            <span className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400 shrink-0">
                              {formatDateTime(ev.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Account Transaction & Booking History */}
                  <div className="border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] flex items-center justify-center">
                          <Receipt className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-display font-bold text-sm text-[#0A0A0A] dark:text-[#F5F5F7]">
                            Account Transaction & Booking History ({inspectedUser.transactions.length})
                          </h3>
                          <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                            All service bookings, quotes, amounts in LKR, and status updates.
                          </p>
                        </div>
                      </div>
                    </div>

                    {inspectedUser.transactions.length === 0 ? (
                      <p className="text-xs text-neutral-500 dark:text-zinc-400 py-4 text-center bg-neutral-50 dark:bg-[#18181D] rounded-xl">
                        No service requests or booking transactions recorded for this account yet.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {inspectedUser.transactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="p-3.5 rounded-xl border border-neutral-200 dark:border-white/[0.07] bg-neutral-50/70 dark:bg-[#18181D] space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[11px] text-neutral-400 dark:text-zinc-500">
                                    #{tx.id}
                                  </span>
                                  <span className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                                    {tx.title}
                                  </span>
                                </div>
                                <p className="text-[11px] text-neutral-500 dark:text-zinc-400 mt-0.5">
                                  {tx.customerName} → {tx.providerName} · {tx.categoryName} ({tx.subcategory})
                                </p>
                              </div>
                              <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-medium capitalize rounded-md border ${
                                    REQUEST_STATUS_STYLES[tx.status]
                                  }`}
                                >
                                  {tx.status.replace('_', ' ')}
                                </span>
                                {tx.quotation ? (
                                  <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#A3E600]">
                                    {formatLkr(tx.quotation.amountLkr)}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-neutral-400 dark:text-zinc-500">
                                    No quote yet
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-zinc-400 pt-1.5 border-t border-neutral-200/70 dark:border-white/[0.06]">
                              <span>
                                Location: {tx.city}, {tx.district} · Slot: {tx.preferredDate} ({tx.preferredTime})
                              </span>
                              <span>Updated {formatDateTime(tx.updatedAt)}</span>
                            </div>
                            {tx.quotation?.breakdown && (
                              <p className="text-[11px] text-neutral-600 dark:text-zinc-300 bg-white dark:bg-[#111114] px-2.5 py-1.5 rounded-lg border border-neutral-200/70 dark:border-white/[0.06]">
                                Quote note: {tx.quotation.breakdown}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Saved Addresses, Reviews & Reports */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Saved Addresses ({inspectedUser.user.savedAddresses?.length || 0})</span>
                      </div>
                      {(inspectedUser.user.savedAddresses || []).length === 0 ? (
                        <p className="text-xs text-neutral-500 dark:text-zinc-400">No saved addresses.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {(inspectedUser.user.savedAddresses || []).map((addr) => (
                            <div
                              key={addr.id}
                              className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.06]"
                            >
                              <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                                {addr.label} {addr.isDefault ? '· Default' : ''}
                              </p>
                              <p className="text-neutral-500 dark:text-zinc-400">
                                {addr.city}, {addr.district}
                                {addr.addressNote ? ` — ${addr.addressNote}` : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-4 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                        <Star className="w-3.5 h-3.5" />
                        <span>Reviews ({inspectedUser.reviews.length})</span>
                      </div>
                      {inspectedUser.reviews.length === 0 ? (
                        <p className="text-xs text-neutral-500 dark:text-zinc-400">No reviews recorded.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {inspectedUser.reviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.06]"
                            >
                              <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                                {rev.rating}/5 stars · {rev.customerName}
                              </p>
                              <p className="text-neutral-600 dark:text-zinc-300 mt-0.5">{rev.comment}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {inspectedUser.reports.length > 0 && (
                        <div className="pt-2 border-t border-neutral-100 dark:border-white/[0.06] space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Support Reports ({inspectedUser.reports.length})</span>
                          </div>
                          {inspectedUser.reports.map((rep) => (
                            <div
                              key={rep.id}
                              className="p-2.5 rounded-xl bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs"
                            >
                              <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">
                                {rep.reason} ({rep.status})
                              </p>
                              <p className="text-neutral-600 dark:text-zinc-300 mt-0.5">{rep.details}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
