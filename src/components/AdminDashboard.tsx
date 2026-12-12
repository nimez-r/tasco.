import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Plus, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import type {
  CategoryItem,
  HomepageConfig,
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

interface AdminDashboardProps {
  onBootstrapRefresh: () => void;
}

export function AdminDashboard({ onBootstrapRefresh }: AdminDashboardProps) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<
    'overview' | 'providers' | 'customers' | 'categories' | 'bookings' | 'reports' | 'content'
  >('overview');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [downloadingKit, setDownloadingKit] = useState(false);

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
            Marketplace verification, category governance, booking oversight, and safety moderation.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'providers', label: 'Providers' },
            { id: 'customers', label: 'Customers' },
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
                    <p className="text-neutral-500 dark:text-zinc-400">{p.displayName} · {p.email}</p>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'customers' && (
        <div className="mt-6 bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-white/[0.08] text-neutral-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-medium">Account</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Location</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/[0.06] text-neutral-700 dark:text-zinc-300">
              {data.users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center text-neutral-500 dark:text-zinc-400">
                    Registered customer and provider accounts will appear here.
                  </td>
                </tr>
              ) : (
                data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">{u.name}</p>
                      <p className="text-neutral-500 dark:text-zinc-400">{u.email} · {u.phone}</p>
                    </td>
                    <td className="py-3 px-4 capitalize">{u.role}</td>
                    <td className="py-3 px-4">{u.city}, {u.district}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleUserSuspend(u.id, !u.suspended)}
                        className={`px-2.5 py-1 rounded-md border ${
                          u.suspended
                            ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                            : 'border-neutral-200 dark:border-white/[0.1] text-neutral-700 dark:text-zinc-300'
                        }`}
                      >
                        {u.suspended ? 'Suspended (Restore)' : 'Active (Suspend)'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
                    <span className="font-mono capitalize text-[#0A0A0A] dark:text-[#A3E600]">{r.status}</span>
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
    </div>
  );
}
