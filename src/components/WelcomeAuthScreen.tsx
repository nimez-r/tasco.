import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Lock, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import type { CategoryItem, ProviderProfile, PublicUser } from '../../shared/types.ts';
import { SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { ForgotPasswordFlow } from './ForgotPasswordFlow.tsx';
import { TascoLogo } from './TascoLogo.tsx';

interface WelcomeAuthScreenProps {
  categories: CategoryItem[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSuccess: (user: PublicUser, providerProfile: ProviderProfile | null) => void;
}

export function WelcomeAuthScreen({
  categories,
  theme,
  onToggleTheme,
  onSuccess,
}: WelcomeAuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register_customer' | 'register_provider' | 'forgot_password'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [district, setDistrict] = useState('Colombo');
  const [city, setCity] = useState('Colombo 05 (Havelock Town)');

  // Provider fields
  const [businessName, setBusinessName] = useState('');
  const [primaryCategoryId, setPrimaryCategoryId] = useState(categories[0]?.id || 'cat-home');
  const [selectedSubcats, setSelectedSubcats] = useState<string[]>([]);
  const [startingPriceLkr, setStartingPriceLkr] = useState('2500');
  const [experienceYears, setExperienceYears] = useState('3');
  const [tagline, setTagline] = useState('');

  // Separate Admin modal (opened via #admin URL or 5 rapid taps on logo)
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminStatus, setAdminStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [adminName, setAdminName] = useState('tasco Administrator');
  const [adminEmail, setAdminEmail] = useState('admin@tasco.lk');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);

  const logoTapCount = useRef(0);
  const logoTapTimer = useRef<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!primaryCategoryId && categories[0]?.id) {
      setPrimaryCategoryId(categories[0].id);
    }
  }, [categories, primaryCategoryId]);

  useEffect(() => {
    const checkHash = () => {
      if (
        window.location.hash === '#admin' ||
        new URLSearchParams(window.location.search).get('admin') === '1'
      ) {
        setAdminOpen(true);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  useEffect(() => {
    if (adminOpen) {
      apiRequest<{ envConfigured: boolean; claimed: boolean }>('/api/admin/status')
        .then(setAdminStatus)
        .catch(() => setAdminStatus({ envConfigured: false, claimed: false }));
    }
  }, [adminOpen]);

  function handleLogoTap() {
    logoTapCount.current += 1;
    if (logoTapTimer.current) {
      window.clearTimeout(logoTapTimer.current);
    }
    if (logoTapCount.current >= 5) {
      logoTapCount.current = 0;
      setAdminError(null);
      setAdminOpen(true);
      return;
    }
    logoTapTimer.current = window.setTimeout(() => {
      logoTapCount.current = 0;
    }, 2000);
  }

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAdminError(null);
    setAdminLoading(true);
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
      setAdminOpen(false);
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
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setAdminLoading(false);
    }
  }

  const inputClass =
    'w-full px-3.5 py-2.5 text-[13.5px] rounded-xl bg-neutral-50 dark:bg-[#18181D] dark:[&>option]:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-200 dark:border-white/[0.08] placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#A3E600] transition-colors';

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col items-center bg-[#FAFAFA] bg-[radial-gradient(ellipse_at_top,rgba(163,230,0,0.15),transparent_58%)] dark:bg-[#050507] dark:bg-[radial-gradient(ellipse_at_top,rgba(163,230,0,0.06),transparent_55%)] text-[#0A0A0A] dark:text-[#F5F5F7] px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] transition-colors duration-150">
      <div className="my-auto w-full max-w-[348px] sm:max-w-[392px] mx-auto flex flex-col gap-2.5">
        {/* Compact Header Paired Tightly With Sign-In Panel */}
        <header className="flex items-center justify-between px-1 shrink-0">
          <button
            type="button"
            onClick={handleLogoTap}
            className="py-1 focus:outline-none"
            aria-label="tasco"
          >
            <TascoLogo size="md" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] text-neutral-700 dark:text-zinc-300 hover:border-neutral-400 dark:hover:border-white/20 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#A3E600]" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        {/* Sleek Slim Centered Auth Card */}
        <main className="w-full bg-white dark:bg-[#111114] border border-neutral-200/90 dark:border-white/[0.08] rounded-[26px] p-4 sm:p-5 shadow-[inset_0_1px_0_rgba(163,230,0,0.16),0_12px_40px_rgba(163,230,0,0.14),0_2px_10px_rgba(0,0,0,0.04)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
          {/* Mode Segmented Tabs (3 clean tabs only: Sign In | Customer | Provider) */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl mb-4">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register_customer', label: 'Customer' },
              { id: 'register_provider', label: 'Provider' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id as typeof mode);
                  setError(null);
                }}
                className={`min-h-[34px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === item.id || (mode === 'forgot_password' && item.id === 'login')
                    ? 'bg-white dark:bg-[#A3E600] text-[#0A0A0A] shadow-xs dark:shadow-none'
                    : 'text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-3 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/20 rounded-xl">
              {error}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <h1 className="font-display font-bold text-lg sm:text-xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
                  Sign in
                </h1>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 dark:text-zinc-400 mb-1">
                    Mobile number
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="077 123 4567"
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode('forgot_password');
                      }}
                      className="text-[11px] font-semibold text-[#3F6212] dark:text-[#A3E600] hover:underline"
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
                    placeholder="Password"
                    className={inputClass}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] py-2.5 px-4 text-sm font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(163,230,0,0.34)] dark:shadow-[0_6px_20px_rgba(163,230,0,0.16)]"
              >
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}

          {mode === 'forgot_password' && (
            <ForgotPasswordFlow
              initialPhone={phone}
              inputClassName={inputClass}
              onBackToSignIn={() => {
                setError(null);
                setMode('login');
              }}
              onSuccess={onSuccess}
            />
          )}

          {(mode === 'register_customer' || mode === 'register_provider') && (
            <form
              onSubmit={(e) => handleRegister(e, mode === 'register_provider' ? 'provider' : 'customer')}
              className="space-y-3"
            >
              <div>
                <h1 className="font-display font-bold text-xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
                  {mode === 'register_provider' ? 'Register as Provider' : 'Create Customer Account'}
                </h1>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  aria-label="Full name"
                  className={inputClass}
                />
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile number (077 123 4567)"
                  aria-label="Mobile number"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email (optional)"
                  aria-label="Email address optional"
                  className={inputClass}
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min. 6 chars)"
                  aria-label="Password"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  aria-label="District"
                  className={inputClass}
                >
                  {SRI_LANKA_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  aria-label="City"
                  className={inputClass}
                >
                  {districtObj.cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'register_provider' && (
                <div className="pt-2.5 border-t border-neutral-200 dark:border-white/[0.08] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Business / Trade name"
                      aria-label="Business name"
                      className={inputClass}
                    />
                    <select
                      value={primaryCategoryId}
                      onChange={(e) => {
                        setPrimaryCategoryId(e.target.value);
                        setSelectedSubcats([]);
                      }}
                      aria-label="Primary category"
                      className={inputClass}
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedCategory && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCategory.subcategories.map((sub) => {
                        const active = selectedSubcats.includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => toggleSubcat(sub)}
                            className={`px-2.5 py-1 text-xs rounded-xl border transition-colors ${
                              active
                                ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] border-[#0A0A0A] dark:border-[#A3E600] font-semibold'
                                : 'bg-neutral-50 dark:bg-[#18181D] text-neutral-700 dark:text-zinc-300 border-neutral-200 dark:border-white/[0.08]'
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      min={500}
                      step={100}
                      value={startingPriceLkr}
                      onChange={(e) => setStartingPriceLkr(e.target.value)}
                      placeholder="Starting LKR"
                      aria-label="Starting price LKR"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      placeholder="Years exp"
                      aria-label="Experience years"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>

                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Short headline (optional)"
                    aria-label="Short headline"
                    className={inputClass}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 px-4 text-sm font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-2xl transition-colors disabled:opacity-60 shadow-[0_6px_22px_rgba(163,230,0,0.34)] dark:shadow-[0_6px_20px_rgba(163,230,0,0.16)]"
              >
                {loading
                  ? 'Creating account...'
                  : mode === 'register_provider'
                    ? 'Create Provider Account'
                    : 'Create Customer Account'}
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Separate Private Admin Login Modal (via #admin or 5 taps on logo) */}
      {adminOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Administrator sign in"
        >
          <div className="bg-white dark:bg-[#111114] border-t sm:border border-neutral-200 dark:border-white/[0.08] rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#0A0A0A] dark:text-[#A3E600]" />
                <h2 className="font-display font-bold text-base text-[#0A0A0A] dark:text-[#F5F5F7]">
                  Admin Portal
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAdminOpen(false)}
                aria-label="Close admin login"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 dark:text-zinc-400 hover:bg-neutral-100 dark:hover:bg-[#18181D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adminError && (
              <div className="px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/20 rounded-2xl">
                {adminError}
              </div>
            )}

            <form onSubmit={handleAdminSubmit} className="space-y-3.5">
              {adminStatus && !adminStatus.envConfigured && !adminStatus.claimed ? (
                <>
                  <div className="flex items-start gap-2.5 p-3.5 bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] rounded-2xl">
                    <ShieldCheck className="w-4 h-4 text-[#0A0A0A] dark:text-[#A3E600] mt-0.5 shrink-0" />
                    <p className="text-xs text-neutral-600 dark:text-zinc-300 leading-relaxed">
                      First-run setup: claim your administrator credentials.
                    </p>
                  </div>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Administrator name"
                    className={inputClass}
                  />
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="Administrator email"
                    className={inputClass}
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Admin password (min. 8 chars)"
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={adminLoading}
                    className="w-full min-h-[48px] py-3 px-4 text-sm font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-2xl transition-colors disabled:opacity-60"
                  >
                    {adminLoading ? 'Claiming...' : 'Claim Admin Access'}
                  </button>
                </>
              ) : (
                <>
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter administrator passcode"
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={adminLoading}
                    className="w-full min-h-[48px] py-3 px-4 text-sm font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-2xl transition-colors disabled:opacity-60"
                  >
                    {adminLoading ? 'Verifying...' : 'Open Admin Console'}
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
