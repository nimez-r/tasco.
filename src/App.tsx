import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  Compass,
  Heart,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  MoreVertical,
  Shield,
  Sun,
  User,
  X,
} from 'lucide-react';
import type {
  CategoryItem,
  HomepageConfig,
  NotificationItem,
  PlatformAnnouncement,
  ProviderProfile,
  PublicUser,
  ReviewItem,
} from '../shared/types.ts';
import { calculateDistanceKm, SRI_LANKA_DISTRICTS } from '../shared/sriLankaLocations.ts';
import { apiRequest, setAuthToken } from './lib/api.ts';
import { useTheme } from './hooks/useTheme.ts';
import { useAppIcon, type AppIconPreference } from './hooks/useAppIcon.ts';
import { TascoLogo } from './components/TascoLogo.tsx';
import { WelcomeAuthScreen } from './components/WelcomeAuthScreen.tsx';
import { HomeView } from './components/HomeView.tsx';
import { ExploreView } from './components/ExploreView.tsx';
import { ProviderProfileView } from './components/ProviderProfileView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { RequestServiceModal } from './components/RequestServiceModal.tsx';
import { CustomerDashboard } from './components/CustomerDashboard.tsx';
import { ProviderDashboard } from './components/ProviderDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { SupportAboutView } from './components/SupportAboutView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import type { ProviderCardData } from './components/ProviderCard.tsx';

type AppView =
  | 'home'
  | 'explore'
  | 'provider_profile'
  | 'customer_dashboard'
  | 'provider_dashboard'
  | 'admin_dashboard'
  | 'support';

export default function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const { appIcon, setAppIcon } = useAppIcon(theme);
  const [view, setView] = useState<AppView>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dotsMenuOpen, setDotsMenuOpen] = useState(false);
  const dotsMenuRef = useRef<HTMLDivElement>(null);

  // Bootstrap marketplace data
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [homepageConfig, setHomepageConfig] = useState<HomepageConfig>({
    heroHeadline: 'Find the right person. Get it done.',
    heroSubheadline:
      'Connect directly with verified electricians, plumbers, photographers, mechanics, cleaners, and designers across Sri Lanka.',
    frequentlyRequested: [
      'Electrician',
      'Photographer',
      'House Cleaning',
      'Vehicle Mechanic',
      'Graphic Designer',
    ],
  });
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [allProviders, setAllProviders] = useState<ProviderCardData[]>([]);
  const [publicReviews, setPublicReviews] = useState<ReviewItem[]>([]);

  // Auth & session state
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [myProviderProfile, setMyProviderProfile] = useState<ProviderProfile | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // In-app Auth Modal (for guest users attempting restricted actions mid-browse)
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<
    'login' | 'register_customer' | 'register_provider' | 'admin'
  >('login');

  // Search & Discovery state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('Colombo');
  const [exploreSort, setExploreSort] = useState('recommended');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Selected provider & modals
  const [activeProfileProvider, setActiveProfileProvider] = useState<ProviderCardData | null>(null);
  const [recentlyViewed, setRecentlyViewed] = useState<ProviderCardData[]>([]);
  const [requestTargetProvider, setRequestTargetProvider] = useState<ProviderCardData | null>(null);
  const [customerDashTab, setCustomerDashTab] = useState<
    'bookings' | 'messages' | 'favorites' | 'notifications' | 'profile'
  >('bookings');
  const [messageTargetProvider, setMessageTargetProvider] = useState<ProviderCardData | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const [boot, provRes] = await Promise.all([
        apiRequest<{
          categories: CategoryItem[];
          homepageConfig: HomepageConfig;
          announcements: PlatformAnnouncement[];
          publicReviews: ReviewItem[];
        }>('/api/bootstrap'),
        apiRequest<{ providers: ProviderCardData[] }>('/api/providers'),
      ]);
      setCategories(boot.categories);
      setHomepageConfig(boot.homepageConfig);
      setAnnouncements(boot.announcements);
      setPublicReviews(boot.publicReviews);
      setAllProviders(provRes.providers);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dotsMenuRef.current && !dotsMenuRef.current.contains(e.target as Node)) {
        setDotsMenuOpen(false);
      }
    }
    if (dotsMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [dotsMenuOpen]);

  const refreshMe = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await apiRequest<{
        user: PublicUser;
        providerProfile: ProviderProfile | null;
        notifications: NotificationItem[];
      }>('/api/auth/me');
      setCurrentUser(res.user);
      setMyProviderProfile(res.providerProfile);
      setNotifications(res.notifications || []);
    } catch {
      // ignore
    }
  }, [currentUser]);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3500);
  }

  function handleSelectAppIcon(next: AppIconPreference) {
    setAppIcon(next);
    const label =
      next === 'dark'
        ? 'Black Edition'
        : next === 'light'
          ? 'White Edition'
          : 'Auto (Follow Theme)';
    showToast(`Home icon updated to ${label}`);
  }

  function handleAuthSuccess(user: PublicUser, providerProfile: ProviderProfile | null) {
    setCurrentUser(user);
    setMyProviderProfile(providerProfile);
    setDrawerOpen(false);
    setDotsMenuOpen(false);
    if (user.district) {
      setSelectedDistrict(user.district);
    }
    if (user.role === 'admin') {
      setView('admin_dashboard');
    } else if (user.role === 'provider') {
      setView('provider_dashboard');
    } else {
      setView('home');
      apiRequest<{ notifications: NotificationItem[] }>('/api/auth/me')
        .then((res) => setNotifications(res.notifications || []))
        .catch(() => {});
    }
    showToast(`Signed in as ${user.name}`);
  }

  function handleSignOut() {
    setAuthToken(null);
    setCurrentUser(null);
    setMyProviderProfile(null);
    setNotifications([]);
    setDrawerOpen(false);
    setDotsMenuOpen(false);
    setView('home');
  }

  function navigateTo(nextView: AppView, dashTab?: typeof customerDashTab) {
    setDrawerOpen(false);
    setDotsMenuOpen(false);
    if (dashTab) {
      setCustomerDashTab(dashTab);
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openProtectedCustomerTab(tab: typeof customerDashTab) {
    setDrawerOpen(false);
    setDotsMenuOpen(false);
    if (!currentUser) {
      setAuthInitialTab('login');
      setAuthModalOpen(true);
      return;
    }
    setCustomerDashTab(tab);
    setView('customer_dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSearch(query: string, district?: string) {
    setSearchQuery(query);
    if (typeof district === 'string') setSelectedDistrict(district);
    setSelectedCategory('');
    setExploreSort('recommended');
    setView('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (currentUser && query.trim()) {
      apiRequest<{ recentSearches: string[] }>('/api/account/search-history', {
        method: 'POST',
        body: JSON.stringify({ query: query.trim() }),
      })
        .then((res) =>
          setCurrentUser((prev) => (prev ? { ...prev, recentSearches: res.recentSearches } : prev))
        )
        .catch(() => {});
    }
  }

  function handleBrowseCategory(categoryId: string) {
    setSelectedCategory(categoryId);
    setSearchQuery('');
    setExploreSort('recommended');
    setView('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleViewProfile(provider: ProviderCardData) {
    setActiveProfileProvider(provider);
    setRecentlyViewed((prev) => [provider, ...prev.filter((p) => p.id !== provider.id)].slice(0, 6));
    setView('provider_profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleToggleFavorite(providerId: string) {
    if (!currentUser) {
      setAuthInitialTab('login');
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ favorites: string[] }>(`/api/account/favorites/${providerId}`, {
        method: 'POST',
      });
      setCurrentUser((prev) => (prev ? { ...prev, favorites: res.favorites } : prev));
    } catch {
      // ignore
    }
  }

  async function handleToggleBlock(providerId: string) {
    if (!currentUser) return;
    try {
      const res = await apiRequest<{ blockedProviderIds: string[] }>(
        `/api/account/block/${providerId}`,
        { method: 'POST' }
      );
      setCurrentUser((prev) =>
        prev ? { ...prev, blockedProviderIds: res.blockedProviderIds } : prev
      );
      showToast('Provider block preference updated.');
      loadBootstrap();
      setView('explore');
    } catch {
      // ignore
    }
  }

  function handleMessageProvider(provider: ProviderCardData) {
    if (!currentUser) {
      setAuthInitialTab('login');
      setAuthModalOpen(true);
      return;
    }
    setMessageTargetProvider(provider);
    setCustomerDashTab('messages');
    setView('customer_dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const nearbyProviders = useMemo(() => {
    const distObj = SRI_LANKA_DISTRICTS.find((d) => d.name === selectedDistrict);
    const refLat = userCoords?.lat ?? distObj?.lat ?? 6.9271;
    const refLng = userCoords?.lng ?? distObj?.lng ?? 79.8612;
    return [...allProviders]
      .map((p) => ({
        ...p,
        distanceKm: calculateDistanceKm(refLat, refLng, p.lat, p.lng),
      }))
      .sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }, [allProviders, selectedDistrict, userCoords]);

  const featuredProviders = useMemo(
    () =>
      [...allProviders].sort(
        (a, b) =>
          Number(b.isFeatured) - Number(a.isFeatured) ||
          b.ratingAverage - a.ratingAverage
      ),
    [allProviders]
  );

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  // First-open Welcome Sign-In Screen (required before entering app)
  if (!currentUser) {
    return (
      <>
        <WelcomeAuthScreen
          categories={categories}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSuccess={handleAuthSuccess}
        />
        <OfflineIndicator />
      </>
    );
  }

  const drawerNavItemClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-3 px-3.5 min-h-[44px] rounded-2xl text-sm font-medium transition-colors ${
      active
        ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] font-semibold'
        : 'text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-[#18181D]'
    }`;

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col bg-[#FAFAFA] bg-[radial-gradient(ellipse_at_top,rgba(163,230,0,0.13),transparent_58%)] dark:bg-[#050507] dark:bg-[radial-gradient(ellipse_at_top,rgba(163,230,0,0.06),transparent_55%)] text-[#0A0A0A] dark:text-[#F5F5F7] transition-colors duration-150">
      {/* Minimalist App Top Bar (Safe-area aware for iPhone notch/status bar + 56px row) */}
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] bg-white/95 dark:bg-[#0D0E12]/90 backdrop-blur-xl border-b border-neutral-200 dark:border-white/[0.08] shadow-[0_1px_24px_rgba(163,230,0,0.10)] dark:shadow-[0_1px_24px_rgba(163,230,0,0.04)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Three Lines (☰) + App Brand */}
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setDotsMenuOpen(false);
                setDrawerOpen(true);
              }}
              aria-label="Open navigation panel"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#0A0A0A] dark:text-[#F5F5F7] hover:bg-neutral-100 dark:hover:bg-[#18181D] transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="px-1.5 py-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] dark:focus-visible:ring-[#A3E600]"
              aria-label="tasco home"
            >
              <TascoLogo size="md" />
            </button>
          </div>

          {/* Center Quick Desktop Tabs (hidden on mobile & tablet) */}
          <nav className="hidden lg:flex items-center gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-2xl">
            {[
              { id: 'home', label: 'Home' },
              { id: 'explore', label: 'Explore' },
              ...(currentUser?.role === 'admin'
                ? [{ id: 'admin_dashboard', label: 'Admin' }]
                : currentUser?.role === 'provider'
                  ? [{ id: 'provider_dashboard', label: 'Workspace' }]
                  : [{ id: 'customer_dashboard', label: 'Bookings' }]),
              { id: 'support', label: 'Support' },
            ].map((tabItem) => {
              const isActive = view === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => {
                    if (tabItem.id === 'customer_dashboard') {
                      openProtectedCustomerTab('bookings');
                    } else {
                      navigateTo(tabItem.id as AppView);
                    }
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white dark:bg-[#A3E600] text-[#0A0A0A] shadow-xs dark:shadow-none'
                      : 'text-neutral-600 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
                  }`}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Theme Switch + Notifications shortcut + Three Dots (⋮) */}
          <div className="flex items-center gap-1 shrink-0 relative" ref={dotsMenuRef}>
            {!currentUser && (
              <button
                type="button"
                onClick={() => {
                  setAuthInitialTab('login');
                  setAuthModalOpen(true);
                }}
                className="px-3.5 min-h-[36px] text-xs font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors whitespace-nowrap mr-0.5"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-[#18181D] transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px] text-[#A3E600]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDotsMenuOpen((open) => !open)}
              aria-label="More options"
              aria-expanded={dotsMenuOpen}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-neutral-700 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-[#18181D] transition-colors shrink-0"
            >
              <MoreVertical className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#A3E600]" />
              )}
            </button>

            {/* Three Dots Popover Menu */}
            {dotsMenuOpen && (
              <div className="absolute right-0 top-12 w-60 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-3xl shadow-xl p-2 z-50">
                <div className="px-3 py-2.5 mb-1 rounded-2xl bg-neutral-50 dark:bg-[#18181D]">
                  <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                    {currentUser.name}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-zinc-400 capitalize mt-0.5">
                    {currentUser.role} · {currentUser.district}
                  </p>
                </div>

                {currentUser && currentUser.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => openProtectedCustomerTab('notifications')}
                    className="w-full flex items-center justify-between gap-2 px-3 min-h-[40px] text-xs font-medium text-[#0A0A0A] dark:text-zinc-200 hover:bg-neutral-100 dark:hover:bg-[#18181D] rounded-xl"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Bell className="w-4 h-4 text-neutral-500 dark:text-zinc-400" />
                      <span>Notifications</span>
                    </span>
                    {unreadNotifications > 0 && (
                      <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[#A3E600] text-[#050507] tabular-nums">
                        {unreadNotifications}
                      </span>
                    )}
                  </button>
                )}

                {currentUser && currentUser.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => openProtectedCustomerTab('profile')}
                    className="w-full flex items-center gap-2.5 px-3 min-h-[40px] text-xs font-medium text-[#0A0A0A] dark:text-zinc-200 hover:bg-neutral-100 dark:hover:bg-[#18181D] rounded-xl"
                  >
                    <User className="w-4 h-4 text-neutral-500 dark:text-zinc-400" />
                    <span>Account Settings</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigateTo('support')}
                  className="w-full flex items-center gap-2.5 px-3 min-h-[40px] text-xs font-medium text-[#0A0A0A] dark:text-zinc-200 hover:bg-neutral-100 dark:hover:bg-[#18181D] rounded-xl"
                >
                  <HelpCircle className="w-4 h-4 text-neutral-500 dark:text-zinc-400" />
                  <span>About & Support</span>
                </button>

                <div className="my-1.5 px-2">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                        theme === 'light'
                          ? 'bg-white text-[#0A0A0A] shadow-xs'
                          : 'text-neutral-600 dark:text-zinc-400'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                        theme === 'dark'
                          ? 'bg-[#A3E600] text-[#050507]'
                          : 'text-neutral-600 dark:text-zinc-400'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>Dark</span>
                    </button>
                  </div>
                </div>

                {currentUser && (
                  <>
                    <div className="my-1 border-t border-neutral-100 dark:border-white/[0.06]" />
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-3 min-h-[40px] text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Left-to-Right Slide-Out Navigation Drawer */}
      <div
        className={`fixed inset-0 z-50 overflow-hidden transition-opacity duration-200 ${
          drawerOpen ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible'
        }`}
        aria-hidden={!drawerOpen}
      >
        <div
          className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
        />

        <aside
          role="dialog"
          aria-modal="true"
          aria-label="App navigation drawer"
          className={`relative h-full w-76 max-w-[84vw] bg-white dark:bg-[#111114] border-r border-neutral-200 dark:border-white/[0.08] flex flex-col justify-between pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-4 transform transition-transform duration-200 ease-out ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="space-y-4 overflow-y-auto ios-scroll no-scrollbar">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-white/[0.06]">
              <TascoLogo size="md" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation panel"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 dark:text-zinc-400 hover:bg-neutral-100 dark:hover:bg-[#18181D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Active User Card */}
            <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200/70 dark:border-white/[0.06]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507] font-display font-bold text-sm flex items-center justify-center shrink-0">
                  {currentUser.name
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                    {currentUser.name}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400 capitalize truncate">
                    {currentUser.role} · {currentUser.district}
                  </p>
                </div>
              </div>
            </div>

            {/* Tab Links */}
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className={drawerNavItemClass(view === 'home')}
              >
                <span className="inline-flex items-center gap-3">
                  <Home className="w-4 h-4" />
                  <span>Home</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('');
                  navigateTo('explore');
                }}
                className={drawerNavItemClass(view === 'explore')}
              >
                <span className="inline-flex items-center gap-3">
                  <Compass className="w-4 h-4" />
                  <span>Explore Services</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => openProtectedCustomerTab('bookings')}
                className={drawerNavItemClass(
                  view === 'customer_dashboard' && customerDashTab === 'bookings'
                )}
              >
                <span className="inline-flex items-center gap-3">
                  <CalendarCheck className="w-4 h-4" />
                  <span>My Bookings</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => openProtectedCustomerTab('messages')}
                className={drawerNavItemClass(
                  view === 'customer_dashboard' && customerDashTab === 'messages'
                )}
              >
                <span className="inline-flex items-center gap-3">
                  <MessageSquare className="w-4 h-4" />
                  <span>Messages</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => openProtectedCustomerTab('favorites')}
                className={drawerNavItemClass(
                  view === 'customer_dashboard' && customerDashTab === 'favorites'
                )}
              >
                <span className="inline-flex items-center gap-3">
                  <Heart className="w-4 h-4" />
                  <span>Saved Providers</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => openProtectedCustomerTab('notifications')}
                className={drawerNavItemClass(
                  view === 'customer_dashboard' && customerDashTab === 'notifications'
                )}
              >
                <span className="inline-flex items-center gap-3">
                  <Bell className="w-4 h-4" />
                  <span>Notifications</span>
                </span>
                {unreadNotifications > 0 && (
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#A3E600] text-[#050507] tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <div className="my-2 border-t border-neutral-100 dark:border-white/[0.06]" />

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  if (currentUser) {
                    navigateTo('provider_dashboard');
                  } else {
                    setAuthInitialTab('register_provider');
                    setAuthModalOpen(true);
                  }
                }}
                className={drawerNavItemClass(view === 'provider_dashboard')}
              >
                <span className="inline-flex items-center gap-3">
                  <Briefcase className="w-4 h-4" />
                  <span>
                    {currentUser?.role === 'provider' || myProviderProfile
                      ? 'Provider Workspace'
                      : 'Become a Provider'}
                  </span>
                </span>
              </button>

              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigateTo('admin_dashboard')}
                  className={drawerNavItemClass(view === 'admin_dashboard')}
                >
                  <span className="inline-flex items-center gap-3">
                    <Shield className="w-4 h-4" />
                    <span>Admin Console</span>
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => navigateTo('support')}
                className={drawerNavItemClass(view === 'support')}
              >
                <span className="inline-flex items-center gap-3">
                  <HelpCircle className="w-4 h-4" />
                  <span>About & Support</span>
                </span>
              </button>
            </nav>
          </div>

          {/* Drawer Footer Controls */}
          <div className="pt-3 border-t border-neutral-100 dark:border-white/[0.06] space-y-3">
            {/* Home Screen Icon Edition Switcher */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-neutral-500 dark:text-zinc-400">
                  Home Icon
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectAppIcon('auto')}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors ${
                    appIcon === 'auto'
                      ? 'bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507]'
                      : 'text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white'
                  }`}
                >
                  Auto
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectAppIcon('dark')}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-colors ${
                    appIcon === 'dark'
                      ? 'border-[#0A0A0A] dark:border-[#A3E600] bg-neutral-100/90 dark:bg-[#18181D] shadow-[0_2px_12px_rgba(163,230,0,0.18)]'
                      : 'border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#14151A] hover:border-neutral-300 dark:hover:border-white/20'
                  }`}
                >
                  <img
                    src="/icon-dark.png"
                    alt="Black Edition"
                    className="w-7 h-7 rounded-lg object-cover border border-black/15 dark:border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                      Black
                    </p>
                    <p className="text-[10px] text-neutral-500 dark:text-zinc-400 truncate">
                      Edition
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectAppIcon('light')}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-colors ${
                    appIcon === 'light'
                      ? 'border-[#0A0A0A] dark:border-[#A3E600] bg-neutral-100/90 dark:bg-[#18181D] shadow-[0_2px_12px_rgba(163,230,0,0.18)]'
                      : 'border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#14151A] hover:border-neutral-300 dark:hover:border-white/20'
                  }`}
                >
                  <img
                    src="/icon-light.png"
                    alt="White Edition"
                    className="w-7 h-7 rounded-lg object-cover border border-neutral-200 dark:border-white/15 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#F5F5F7] truncate">
                      White
                    </p>
                    <p className="text-[10px] text-neutral-500 dark:text-zinc-400 truncate">
                      Edition
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-neutral-500 dark:text-zinc-400">
                Appearance
              </span>
              <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 dark:bg-[#18181D] rounded-xl">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-label="Light mode"
                  className={`p-2 rounded-lg transition-colors ${
                    theme === 'light'
                      ? 'bg-white text-[#0A0A0A] shadow-xs'
                      : 'text-neutral-500 dark:text-zinc-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-label="Dark mode"
                  className={`p-2 rounded-lg transition-colors ${
                    theme === 'dark'
                      ? 'bg-[#A3E600] text-[#050507]'
                      : 'text-neutral-500 dark:text-zinc-400'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[42px] flex items-center justify-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/25 hover:bg-red-100 dark:hover:bg-red-950/40 rounded-2xl transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-[calc(4rem+env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] max-w-[calc(100vw-2rem)] z-50 bg-[#0A0A0A] dark:bg-[#18181D] text-white dark:text-[#F5F5F7] text-xs font-medium px-4 py-2.5 rounded-2xl border border-neutral-800 dark:border-white/[0.1] shadow-lg">
          {toastMessage}
        </div>
      )}

      {/* Main App Viewport */}
      <main className="flex-1 w-full min-w-0 pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-8">
        {view === 'home' && (
          <HomeView
            categories={categories}
            homepageConfig={homepageConfig}
            announcements={announcements}
            featuredProviders={featuredProviders}
            nearbyProviders={nearbyProviders}
            recentlyViewed={recentlyViewed}
            currentUser={currentUser}
            selectedDistrict={selectedDistrict}
            onSelectDistrict={setSelectedDistrict}
            onUpdateCoords={setUserCoords}
            onSearch={handleSearch}
            onBrowseCategory={handleBrowseCategory}
            onViewProfile={handleViewProfile}
            onRequestService={(p) => setRequestTargetProvider(p)}
            onToggleFavorite={handleToggleFavorite}
            onOpenBecomeProvider={() => {
              if (currentUser) {
                setView('provider_dashboard');
              } else {
                setAuthInitialTab('register_provider');
                setAuthModalOpen(true);
              }
            }}
          />
        )}

        {view === 'explore' && (
          <ExploreView
            categories={categories}
            currentUser={currentUser}
            initialQuery={searchQuery}
            initialCategory={selectedCategory}
            initialDistrict={selectedDistrict}
            initialSort={exploreSort}
            userCoords={userCoords}
            onUpdateCoords={setUserCoords}
            onToggleFavorite={handleToggleFavorite}
            onViewProfile={handleViewProfile}
            onRequestService={(p) => setRequestTargetProvider(p)}
            onRecordSearch={(q) => {
              if (currentUser) {
                apiRequest('/api/account/search-history', {
                  method: 'POST',
                  body: JSON.stringify({ query: q }),
                }).catch(() => {});
              }
            }}
          />
        )}

        {view === 'provider_profile' && activeProfileProvider && (
          <ProviderProfileView
            providerId={activeProfileProvider.id}
            initialProvider={activeProfileProvider}
            currentUser={currentUser}
            onBack={() => setView('explore')}
            onRequestService={(p) => setRequestTargetProvider(p)}
            onMessageProvider={handleMessageProvider}
            onToggleFavorite={handleToggleFavorite}
            onToggleBlock={handleToggleBlock}
            onRequireAuth={() => {
              setAuthInitialTab('login');
              setAuthModalOpen(true);
            }}
          />
        )}

        {view === 'customer_dashboard' && currentUser && (
          <CustomerDashboard
            user={currentUser}
            allProviders={allProviders}
            notifications={notifications}
            initialTab={customerDashTab}
            initialMessageProvider={messageTargetProvider}
            onUpdateUser={setCurrentUser}
            onRefreshNotifications={refreshMe}
            onViewProfile={handleViewProfile}
            onRequestService={(p) => setRequestTargetProvider(p)}
            onToggleFavorite={handleToggleFavorite}
            onUnblockProvider={handleToggleBlock}
            onOpenSupport={() => navigateTo('support')}
            onBecomeProvider={() => setView('provider_dashboard')}
          />
        )}

        {view === 'provider_dashboard' && currentUser && (
          <ProviderDashboard
            user={currentUser}
            providerProfile={myProviderProfile}
            categories={categories}
            onProfileUpdated={(profile, updatedUser, newToken) => {
              setMyProviderProfile(profile);
              if (updatedUser) setCurrentUser(updatedUser);
              if (newToken) setAuthToken(newToken);
              loadBootstrap();
            }}
            onRefreshNotifications={refreshMe}
          />
        )}

        {view === 'admin_dashboard' && currentUser?.role === 'admin' && (
          <AdminDashboard onBootstrapRefresh={loadBootstrap} />
        )}

        {view === 'support' && (
          <SupportAboutView
            currentUser={currentUser}
            onRequireAuth={() => {
              setAuthInitialTab('login');
              setAuthModalOpen(true);
            }}
            onExplore={() => setView('explore')}
          />
        )}
      </main>

      {/* Mobile & Tablet Bottom Thumb Bar (Safe-area aware above iPhone Home Bar) */}
      <nav
        aria-label="Bottom tabs"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] bg-white/95 dark:bg-[#0D0E12]/90 backdrop-blur-xl border-t border-neutral-200 dark:border-white/[0.08] shadow-[0_-4px_24px_rgba(163,230,0,0.10)] dark:shadow-[0_-4px_24px_rgba(163,230,0,0.04)]"
      >
        <div className="h-14 px-2 grid grid-cols-4 items-center">
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[11px] font-medium transition-colors ${
            view === 'home'
              ? 'text-[#0A0A0A] dark:text-[#A3E600] font-semibold'
              : 'text-neutral-500 dark:text-zinc-400'
          }`}
        >
          <Home className="w-[18px] h-[18px]" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('explore')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[11px] font-medium transition-colors ${
            view === 'explore' || view === 'provider_profile'
              ? 'text-[#0A0A0A] dark:text-[#A3E600] font-semibold'
              : 'text-neutral-500 dark:text-zinc-400'
          }`}
        >
          <Compass className="w-[18px] h-[18px]" />
          <span>Explore</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              setAuthInitialTab('login');
              setAuthModalOpen(true);
            } else if (currentUser.role === 'admin') {
              navigateTo('admin_dashboard');
            } else if (currentUser.role === 'provider') {
              navigateTo('provider_dashboard');
            } else {
              openProtectedCustomerTab('bookings');
            }
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[11px] font-medium transition-colors ${
            (view === 'customer_dashboard' && customerDashTab === 'bookings') ||
            view === 'provider_dashboard' ||
            view === 'admin_dashboard'
              ? 'text-[#0A0A0A] dark:text-[#A3E600] font-semibold'
              : 'text-neutral-500 dark:text-zinc-400'
          }`}
        >
          <CalendarCheck className="w-[18px] h-[18px]" />
          <span>
            {currentUser?.role === 'provider'
              ? 'Jobs'
              : currentUser?.role === 'admin'
                ? 'Admin'
                : 'Bookings'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              setAuthInitialTab('login');
              setAuthModalOpen(true);
            } else if (currentUser.role === 'provider') {
              navigateTo('provider_dashboard');
            } else {
              openProtectedCustomerTab('messages');
            }
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[11px] font-medium transition-colors ${
            view === 'customer_dashboard' && customerDashTab === 'messages'
              ? 'text-[#0A0A0A] dark:text-[#A3E600] font-semibold'
              : 'text-neutral-500 dark:text-zinc-400'
          }`}
        >
          <MessageSquare className="w-[18px] h-[18px]" />
          <span>{currentUser ? 'Messages' : 'Sign In'}</span>
        </button>
        </div>
      </nav>

      <AuthModal
        isOpen={authModalOpen}
        initialTab={authInitialTab}
        categories={categories}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      <RequestServiceModal
        provider={requestTargetProvider}
        currentUser={currentUser}
        onClose={() => setRequestTargetProvider(null)}
        onRequireAuth={() => {
          setRequestTargetProvider(null);
          setAuthInitialTab('login');
          setAuthModalOpen(true);
        }}
        onSubmitted={(req) => {
          showToast(`Request ${req.id} sent to ${req.providerName}`);
          setCustomerDashTab('bookings');
          setView('customer_dashboard');
          refreshMe();
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
