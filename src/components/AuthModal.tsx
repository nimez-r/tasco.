import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import type { CategoryItem, ProviderProfile, PublicUser } from '../../shared/types.ts';
import { SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { ForgotPasswordFlow } from './ForgotPasswordFlow.tsx';
import { TascoLogo } from './TascoLogo.tsx';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'register_customer' | 'register_provider' | 'admin';
  categories: CategoryItem[];
  onClose: () => void;
  onSuccess: (user: PublicUser, providerProfile: ProviderProfile | null) => void;
}

export function AuthModal({
  isOpen,
  initialTab = 'login',
  categories,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register_customer' | 'register_provider' | 'admin' | 'forgot_password'>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [district, setDistrict] = useState('Colombo');
  const [city, setCity] = useState('Colombo 05 (Havelock Town)');

  // Provider-specific registration fields
  const [businessName, setBusinessName] = useState('');
  const [primaryCategoryId, setPrimaryCategoryId] = useState(categories[0]?.id || 'cat-home');
  const [selectedSubcats, setSelectedSubcats] = useState<string[]>([]);
  const [startingPriceLkr, setStartingPriceLkr] = useState('2500');
  const [experienceYears, setExperienceYears] = useState('3');
  const [tagline, setTagline] = useState('');

  // Admin status
  const [adminStatus, setAdminStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [adminName, setAdminName] = useState('tasco Administrator');
  const [adminEmail, setAdminEmail] = useState('admin@tasco.lk');
  const [adminPassword, setAdminPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (isOpen && tab === 'admin') {
      apiRequest<{ envConfigured: boolean; claimed: boolean }>('/api/admin/status')
        .then(setAdminStatus)
        .catch(() => setAdminStatus({ envConfigured: false, claimed: false }));
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const districtObj = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];
  const selectedCategory = categories.find((c) => c.id === primaryCategoryId) || categories[0];

  function handleDistrictChange(newDist: string) {
    setDistrict(newDist);
    const found = SRI_LANKA_DISTRICTS.find((d) => d.name === newDist);
    if (found && found.cities.length > 0) {
      setCity(found.cities[0]);
    }
  }

  function toggleSubcat(sub: string) {
    setSelectedSubcats((prev) =>
      prev.includes(sub) ? prev.filter((s) => s !== sub) : [...prev, sub].slice(0, 5)
    );
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: PublicUser;
        providerProfile: ProviderProfile | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      });
      setAuthToken(res.token);
      onSuccess(res.user, res.providerProfile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent, role: 'customer' | 'provider') {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: PublicUser;
        providerProfile: ProviderProfile | null;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          phone,
          password,
          district,
          city,
          role,
          businessName: role === 'provider' ? businessName : undefined,
          primaryCategoryId: role === 'provider' ? primaryCategoryId : undefined,
          subcategories:
            role === 'provider'
              ? selectedSubcats.length > 0
                ? selectedSubcats
                : [selectedCategory?.subcategories[0] || 'General']
              : undefined,
          startingPriceLkr: role === 'provider' ? Number(startingPriceLkr) || 2500 : undefined,
          experienceYears: role === 'provider' ? Number(experienceYears) || 1 : undefined,
          tagline: role === 'provider' ? tagline : undefined,
        }),
      });
      setAuthToken(res.token);
      onSuccess(res.user, res.providerProfile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const needsClaim = adminStatus && !adminStatus.envConfigured && !adminStatus.claimed;
      const endpoint = needsClaim ? '/api/admin/claim' : '/api/admin/login';
      const res = await apiRequest<{ token: string; email: string; name: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(
          needsClaim
            ? { name: adminName, email: adminEmail, password: adminPassword }
            : { password: adminPassword }
        ),
      });
      setAuthToken(res.token);
      onSuccess(
        {
          id: 'admin',
          name: res.name,
          email: res.email,
          phone: '',
          role: 'admin',
          district: 'Colombo',
          city: 'Colombo 03',
          avatarUrl: '',
          phoneVerified: true,
          emailVerified: true,
          suspended: false,
          favorites: [],
          recentSearches: [],
          blockedProviderIds: [],
          createdAt: new Date().toISOString(),
        },
        null
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] overflow-y-auto ios-scroll"
      role="dialog"
      aria-modal="true"
      aria-label="Account access"
    >
      <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-lg my-auto overflow-hidden">
        <div className="px-6 py-5 border-b border-neutral-200 dark:border-white/[0.08] flex items-center justify-between">
          <TascoLogo size="sm" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === 'login' || tab === 'forgot_password'
                  ? 'bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register_customer');
                setError(null);
              }}
              className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === 'register_customer'
                  ? 'bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
              }`}
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register_provider');
                setError(null);
              }}
              className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === 'register_provider'
                  ? 'bg-white dark:bg-[#111114] text-[#0A0A0A] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
              }`}
            >
              Provider
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="mb-4 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg">
              {error}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7]">Sign in to tasco.</h2>
                <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                  Access your service requests, bookings, quotations, and messages.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Mobile number</label>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="077 123 4567"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-neutral-700 dark:text-zinc-300">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setTab('forgot_password');
                    }}
                    className="text-xs font-semibold text-[#3F6212] dark:text-[#A3E600] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg transition-colors disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {tab === 'forgot_password' && (
            <ForgotPasswordFlow
              initialPhone={phone}
              inputClassName="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
              onBackToSignIn={() => {
                setError(null);
                setTab('login');
              }}
              onSuccess={(user, providerProfile) => {
                onSuccess(user, providerProfile);
                onClose();
              }}
            />
          )}

          {(tab === 'register_customer' || tab === 'register_provider') && (
            <form
              onSubmit={(e) => handleRegister(e, tab === 'register_provider' ? 'provider' : 'customer')}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7]">
                  {tab === 'register_provider' ? 'Register as a service provider' : 'Create a customer account'}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                  {tab === 'register_provider'
                    ? 'Create your professional listing and receive direct requests across Sri Lanka.'
                    : 'Request services, compare LKR quotes, and message professionals directly.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Full name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Kasun Perera"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Mobile number</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="077 123 4567"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Email (optional)</label>
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="kasun@example.lk"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                  />
                </div>
              </div>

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
                  <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">City / Area</label>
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

              {tab === 'register_provider' && (
                <div className="pt-3 border-t border-neutral-200 dark:border-white/[0.08] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Business / Trade name</label>
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g., Lanka Cool AC Services"
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Primary category</label>
                      <select
                        value={primaryCategoryId}
                        onChange={(e) => {
                          setPrimaryCategoryId(e.target.value);
                          setSelectedSubcats([]);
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
                  </div>

                  {selectedCategory && (
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1.5">
                        Services offered (pick up to 5)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCategory.subcategories.map((sub) => {
                          const active = selectedSubcats.includes(sub);
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => toggleSubcat(sub)}
                              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                                active
                                  ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#0A0A0A] border-[#0A0A0A] dark:border-[#A3E600] font-semibold'
                                  : 'bg-white dark:bg-[#18181D] text-neutral-700 dark:text-zinc-300 border-neutral-200 dark:border-white/[0.1] hover:border-neutral-400 dark:hover:border-neutral-500'
                              }`}
                            >
                              {sub}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Starting price (LKR)</label>
                      <input
                        type="number"
                        min={500}
                        step={100}
                        value={startingPriceLkr}
                        onChange={(e) => setStartingPriceLkr(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Experience (years)</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={experienceYears}
                        onChange={(e) => setExperienceYears(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Short headline</label>
                    <input
                      type="text"
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      placeholder="Fast residential & commercial service across Colombo"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg transition-colors disabled:opacity-60"
              >
                {loading
                  ? 'Creating account...'
                  : tab === 'register_provider'
                    ? 'Create Provider Account'
                    : 'Create Customer Account'}
              </button>
            </form>
          )}

          {tab === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              {adminStatus && !adminStatus.envConfigured && !adminStatus.claimed ? (
                <>
                  <div className="flex items-start gap-2.5 p-3 bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-xl">
                    <ShieldCheck className="w-4 h-4 text-[#0A0A0A] dark:text-[#A3E600] mt-0.5 shrink-0" />
                    <div className="text-xs text-neutral-600 dark:text-zinc-300 leading-relaxed">
                      <span className="font-semibold text-[#0A0A0A] dark:text-[#F5F5F7]">First-run administrator setup:</span> No
                      server passcode is set yet. Claim your administrator credentials below to manage categories,
                      provider verification, and reports.
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Administrator name</label>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Administrator email</label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Set admin password (min. 8 characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Choose a strong admin password"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#A3E600] hover:bg-neutral-800 dark:hover:bg-[#95D600] rounded-lg transition-colors disabled:opacity-60"
                  >
                    {loading ? 'Claiming Admin Access...' : 'Claim Admin Access'}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-[#0A0A0A] dark:text-[#A3E600] mt-0.5 shrink-0" />
                    <div>
                      <h2 className="font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7]">Administrator Sign In</h2>
                      <p className="text-xs text-neutral-500 dark:text-zinc-400 mt-0.5">
                        Enter your server administrator passcode or claimed password.
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">
                      Administrator passcode / password
                    </label>
                    <input
                      type="password"
                      required
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.1] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#A3E600] hover:bg-neutral-800 dark:hover:bg-[#95D600] rounded-lg transition-colors disabled:opacity-60"
                  >
                    {loading ? 'Verifying...' : 'Open Admin Console'}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
