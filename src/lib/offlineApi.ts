import { createSeedMarketplaceData } from '../../shared/seedData.ts';
import { formatMobileNumber, isValidMobileNumber, normalizePhoneNumber } from '../../shared/phone.ts';
import { calculateDistanceKm, SRI_LANKA_DISTRICTS } from '../../shared/sriLankaLocations.ts';
import type {
  BookingMessage,
  CategoryItem,
  CustomerPreferences,
  HomepageConfig,
  NotificationItem,
  PasswordSecurityEvent,
  PlatformAnnouncement,
  ProviderProfile,
  PublicUser,
  ReviewItem,
  SavedAddress,
  ServiceRequest,
  SupportReport,
  UserRole,
} from '../../shared/types.ts';

interface OfflineStoredUser extends PublicUser {
  passwordDigest: string;
}

interface OfflineDatabase {
  adminDigest: string | null;
  adminEmail: string | null;
  adminName: string | null;
  homepageConfig: HomepageConfig;
  categories: CategoryItem[];
  users: OfflineStoredUser[];
  providers: ProviderProfile[];
  requests: ServiceRequest[];
  messages: BookingMessage[];
  reviews: ReviewItem[];
  notifications: NotificationItem[];
  reports: SupportReport[];
  announcements: PlatformAnnouncement[];
}

interface OfflineTokenPayload {
  userId: string;
  role: UserRole;
  email: string;
}

const STORAGE_KEY = 'tasco_offline_db_v1';
let memoryFallbackDb: OfflineDatabase | null = null;

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidImageString(val: unknown): val is string {
  if (typeof val !== 'string' || val.length > 750000) return false;
  if (val.startsWith('/src/assets/images/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) return true;
  return false;
}

function sanitizeImageArray(val: unknown, maxItems = 4): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => isValidImageString(item)).slice(0, maxItems);
}

function defaultCustomerPreferences(): CustomerPreferences {
  return {
    preferredContact: 'in_app_chat',
    defaultTimeWindow: 'Morning (8:00 AM – 12:00 PM)',
    notifyQuotes: true,
    notifyMessages: true,
    notifyPromotions: true,
  };
}

function sanitizeSavedAddresses(val: unknown): SavedAddress[] {
  if (!Array.isArray(val)) return [];
  const cleaned = val
    .slice(0, 6)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: cleanString(item.id, 60) || createId('addr'),
      label: cleanString(item.label, 40) || 'Address',
      district: cleanString(item.district, 60) || 'Colombo',
      city: cleanString(item.city, 80) || 'Colombo 05 (Havelock Town)',
      addressNote: cleanString(item.addressNote, 240),
      isDefault: Boolean(item.isDefault),
    }));
  if (cleaned.length > 0 && !cleaned.some((a) => a.isDefault)) {
    cleaned[0].isDefault = true;
  }
  return cleaned;
}

function sanitizeCustomerPreferences(
  val: unknown,
  existing?: CustomerPreferences
): CustomerPreferences {
  const base = existing || defaultCustomerPreferences();
  if (!val || typeof val !== 'object') return base;
  const obj = val as Record<string, unknown>;
  const validContacts = ['in_app_chat', 'phone_call', 'whatsapp'] as const;
  const validWindows = [
    'Morning (8:00 AM – 12:00 PM)',
    'Afternoon (12:00 PM – 4:00 PM)',
    'Evening (4:00 PM – 7:00 PM)',
    'Flexible / Any time',
  ] as const;

  return {
    preferredContact: validContacts.includes(obj.preferredContact as any)
      ? (obj.preferredContact as CustomerPreferences['preferredContact'])
      : base.preferredContact,
    defaultTimeWindow: validWindows.includes(obj.defaultTimeWindow as any)
      ? (obj.defaultTimeWindow as CustomerPreferences['defaultTimeWindow'])
      : base.defaultTimeWindow,
    notifyQuotes: typeof obj.notifyQuotes === 'boolean' ? obj.notifyQuotes : base.notifyQuotes,
    notifyMessages: typeof obj.notifyMessages === 'boolean' ? obj.notifyMessages : base.notifyMessages,
    notifyPromotions:
      typeof obj.notifyPromotions === 'boolean' ? obj.notifyPromotions : base.notifyPromotions,
  };
}

interface OfflineOtpEntry {
  code: string;
  expiresAt: number;
  attempts: number;
}
const offlineOtpMap = new Map<string, OfflineOtpEntry>();

function maskOfflinePhone(rawOrNormalized: string): string {
  const norm = normalizePhoneNumber(rawOrNormalized);
  if (norm.length <= 5) return norm;
  return `+${norm.slice(0, 4)} •••• ${norm.slice(-3)}`;
}

function issueOfflineOtp(rawPhone: string, purpose: 'password_reset' | 'phone_verify') {
  const norm = normalizePhoneNumber(rawPhone);
  const bytes = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    bytes[0] = Math.floor(Math.random() * 900000);
  }
  const code = String(100000 + (bytes[0] % 900000));
  offlineOtpMap.set(`${purpose}:${norm}`, {
    code,
    expiresAt: Date.now() + 1000 * 60 * 10,
    attempts: 0,
  });
  return {
    ok: true,
    deliveryMode: 'preview' as const,
    previewOtp: code,
    expiresInSeconds: 600,
    maskedPhone: maskOfflinePhone(norm),
  };
}

function verifyOfflineOtp(rawPhone: string, code: string, purpose: 'password_reset' | 'phone_verify') {
  const norm = normalizePhoneNumber(rawPhone);
  const key = `${purpose}:${norm}`;
  const entry = offlineOtpMap.get(key);
  const cleaned = code.replace(/\D/g, '');
  if (!entry) throw new Error('No active OTP found. Please request a new code.');
  if (Date.now() > entry.expiresAt) {
    offlineOtpMap.delete(key);
    throw new Error('This OTP has expired. Please request a new code.');
  }
  if (cleaned !== entry.code) {
    entry.attempts += 1;
    if (entry.attempts >= 5) {
      offlineOtpMap.delete(key);
      throw new Error('Too many incorrect OTP attempts. Please request a new code.');
    }
    throw new Error('Incorrect OTP code. Please check and try again.');
  }
  offlineOtpMap.delete(key);
  return true;
}

function createDigest(secret: string): string {
  // Deterministic local digest for offline-only account checks
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < secret.length; i++) {
    const ch = secret.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function createInitialOfflineDb(): OfflineDatabase {
  const seed = createSeedMarketplaceData();
  return {
    adminDigest: null,
    adminEmail: null,
    adminName: null,
    homepageConfig: seed.homepageConfig,
    categories: seed.categories,
    users: [],
    providers: seed.providers,
    requests: [],
    messages: [],
    reviews: seed.reviews,
    notifications: [],
    reports: [],
    announcements: seed.announcements,
  };
}

function loadOfflineDb(): OfflineDatabase {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as OfflineDatabase;
        if (parsed && Array.isArray(parsed.categories) && Array.isArray(parsed.providers)) {
          memoryFallbackDb = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore storage read error
    }
  }
  if (memoryFallbackDb) return memoryFallbackDb;
  const fresh = createInitialOfflineDb();
  saveOfflineDb(fresh);
  return fresh;
}

function saveOfflineDb(db: OfflineDatabase): void {
  memoryFallbackDb = db;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore storage quota errors
    }
  }
}

function appendPasswordSecurityEvent(
  user: OfflineStoredUser,
  method: PasswordSecurityEvent['method'],
  actorLabel: string
): void {
  const now = new Date().toISOString();
  const existing = Array.isArray(user.passwordHistory) ? user.passwordHistory : [];
  user.passwordUpdatedAt = now;
  user.lastPasswordMethod = method;
  user.passwordHistory = [
    {
      id: createId('pw'),
      method,
      timestamp: now,
      actorLabel,
    },
    ...existing,
  ].slice(0, 15);
}

function toPublicUser(user: OfflineStoredUser): PublicUser {
  const { passwordDigest: _ignored, ...rest } = user;
  return rest;
}

function issueOfflineToken(userId: string, role: UserRole, email: string): string {
  const payload: OfflineTokenPayload = { userId, role, email };
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  return `offline-tok:${encoded}`;
}

function parseOfflineToken(token: string | null): OfflineTokenPayload | null {
  if (!token || !token.startsWith('offline-tok:')) return null;
  try {
    const encoded = token.slice('offline-tok:'.length);
    const json = decodeURIComponent(escape(atob(encoded)));
    return JSON.parse(json) as OfflineTokenPayload;
  } catch {
    return null;
  }
}

function addNotification(
  db: OfflineDatabase,
  userId: string,
  title: string,
  body: string,
  type: NotificationItem['type'],
  relatedId?: string
): void {
  db.notifications.unshift({
    id: createId('notif'),
    userId,
    title: title.slice(0, 120),
    body: body.slice(0, 400),
    type,
    relatedId,
    read: false,
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }
}

function recalculateProviderRating(db: OfflineDatabase, providerId: string): void {
  const provider = db.providers.find((p) => p.id === providerId);
  if (!provider) return;
  const activeReviews = db.reviews.filter((r) => r.providerId === providerId && !r.flagged);
  if (activeReviews.length === 0) {
    provider.ratingAverage = 0;
    provider.reviewCount = 0;
    return;
  }
  const sum = activeReviews.reduce((acc, item) => acc + item.rating, 0);
  provider.ratingAverage = Math.round((sum / activeReviews.length) * 10) / 10;
  provider.reviewCount = activeReviews.length;
}

export function syncBootstrapToOfflineCache(data: {
  categories?: CategoryItem[];
  homepageConfig?: HomepageConfig;
  announcements?: PlatformAnnouncement[];
  publicReviews?: ReviewItem[];
}): void {
  const db = loadOfflineDb();
  if (Array.isArray(data.categories) && data.categories.length > 0) {
    db.categories = data.categories;
  }
  if (data.homepageConfig) {
    db.homepageConfig = data.homepageConfig;
  }
  if (Array.isArray(data.announcements)) {
    db.announcements = data.announcements;
  }
  if (Array.isArray(data.publicReviews) && data.publicReviews.length > 0) {
    const existingIds = new Set(db.reviews.map((r) => r.id));
    for (const rev of data.publicReviews) {
      if (!existingIds.has(rev.id)) {
        db.reviews.push(rev);
      }
    }
  }
  saveOfflineDb(db);
}

export function syncProvidersToOfflineCache(providers: ProviderProfile[]): void {
  if (!Array.isArray(providers) || providers.length === 0) return;
  const db = loadOfflineDb();
  const byId = new Map(db.providers.map((p) => [p.id, p]));
  for (const p of providers) {
    byId.set(p.id, p);
  }
  db.providers = Array.from(byId.values());
  saveOfflineDb(db);
}

export async function handleOfflineApiRequest<T>(
  rawPath: string,
  options: RequestInit = {},
  token: string | null = null
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(rawPath, 'https://tasco.local');
  const pathname = url.pathname;
  const auth = parseOfflineToken(token);
  const body =
    typeof options.body === 'string' && options.body.trim().length > 0
      ? (JSON.parse(options.body) as Record<string, any>)
      : {};

  const db = loadOfflineDb();

  const requireUserAuth = (): OfflineTokenPayload => {
    if (!auth) {
      throw new Error('Please sign in to continue');
    }
    return auth;
  };

  const requireAdminAuth = (): OfflineTokenPayload => {
    const session = requireUserAuth();
    if (session.role !== 'admin') {
      throw new Error('Administrator access required');
    }
    return session;
  };

  if (method === 'GET' && pathname === '/api/health') {
    return { ok: true, service: 'tasco-offline' } as T;
  }

  if (method === 'GET' && pathname === '/api/bootstrap') {
    const activeAnnouncements = db.announcements.filter((a) => a.active);
    const activeProviders = db.providers.filter((p) => !p.suspended);
    const featuredProviders = activeProviders
      .filter((p) => p.isFeatured)
      .sort((a, b) => b.ratingAverage - a.ratingAverage);
    const topRatedProviders = [...activeProviders]
      .sort((a, b) => b.ratingAverage - a.ratingAverage || b.completedJobsCount - a.completedJobsCount)
      .slice(0, 6);
    const publicReviews = db.reviews
      .filter((r) => !r.flagged && r.verifiedBooking)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);

    return {
      categories: db.categories,
      homepageConfig: db.homepageConfig,
      announcements: activeAnnouncements,
      featuredProviders,
      topRatedProviders,
      totalProviders: activeProviders.length,
      publicReviews,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/providers') {
    const params = url.searchParams;
    const q = cleanString(params.get('q'), 120).toLowerCase();
    const category = cleanString(params.get('category'), 80);
    const subcategory = cleanString(params.get('subcategory'), 80).toLowerCase();
    const district = cleanString(params.get('district'), 60);
    const city = cleanString(params.get('city'), 80).toLowerCase();
    const sort = cleanString(params.get('sort'), 30) || 'recommended';
    const availableOnly = params.get('availableOnly') === 'true';
    const verifiedOnly = params.get('verifiedOnly') === 'true';
    const minRating = Number(params.get('minRating')) || 0;
    const maxDistanceKm = Number(params.get('maxDistanceKm')) || 0;
    const userLat = Number(params.get('lat'));
    const userLng = Number(params.get('lng'));
    const hasCoords = Number.isFinite(userLat) && Number.isFinite(userLng) && (userLat !== 0 || userLng !== 0);

    let blockedSet = new Set<string>();
    if (auth) {
      const me = db.users.find((u) => u.id === auth.userId);
      if (me) {
        blockedSet = new Set(me.blockedProviderIds || []);
      }
    }

    const districtCoords = district
      ? SRI_LANKA_DISTRICTS.find((d) => d.name.toLowerCase() === district.toLowerCase())
      : undefined;

    const refLat = hasCoords ? userLat : districtCoords?.lat;
    const refLng = hasCoords ? userLng : districtCoords?.lng;

    const categoryMap = new Map(db.categories.map((c) => [c.id, c.name]));

    let results = db.providers
      .filter((p) => !p.suspended && !blockedSet.has(p.id))
      .map((p) => {
        const distanceKm =
          typeof refLat === 'number' && typeof refLng === 'number'
            ? calculateDistanceKm(refLat, refLng, p.lat, p.lng)
            : null;
        return {
          ...p,
          categoryName: categoryMap.get(p.primaryCategoryId) || 'Service',
          distanceKm,
        };
      });

    if (category) {
      results = results.filter(
        (p) => p.primaryCategoryId === category || p.categoryName.toLowerCase() === category.toLowerCase()
      );
    }
    if (subcategory) {
      results = results.filter((p) =>
        p.subcategories.some((s) => s.toLowerCase().includes(subcategory))
      );
    }
    if (district) {
      const target = district.toLowerCase();
      results = results.filter(
        (p) =>
          p.district.toLowerCase() === target ||
          p.coverageDistricts.some((d) => d.toLowerCase() === target)
      );
    }
    if (city) {
      results = results.filter(
        (p) => p.city.toLowerCase().includes(city) || p.district.toLowerCase().includes(city)
      );
    }
    if (availableOnly) {
      results = results.filter((p) => p.availabilityStatus === 'available');
    }
    if (verifiedOnly) {
      results = results.filter((p) => p.isVerified);
    }
    if (minRating > 0) {
      results = results.filter((p) => p.ratingAverage >= minRating);
    }
    if (maxDistanceKm > 0 && typeof refLat === 'number') {
      results = results.filter((p) => p.distanceKm !== null && p.distanceKm <= maxDistanceKm);
    }
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      results = results.filter((p) => {
        const haystack = [
          p.displayName,
          p.businessName,
          p.tagline,
          p.bio,
          p.categoryName,
          p.district,
          p.city,
          ...p.subcategories,
          ...p.skills,
        ]
          .join(' ')
          .toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      });
    }

    if (sort === 'rating') {
      results.sort((a, b) => b.ratingAverage - a.ratingAverage || b.reviewCount - a.reviewCount);
    } else if (sort === 'price_low') {
      results.sort((a, b) => a.startingPriceLkr - b.startingPriceLkr);
    } else if (sort === 'nearest' && typeof refLat === 'number') {
      results.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    } else {
      results.sort(
        (a, b) =>
          Number(b.isFeatured) - Number(a.isFeatured) ||
          Number(b.isVerified) - Number(a.isVerified) ||
          b.ratingAverage - a.ratingAverage
      );
    }

    return { providers: results } as T;
  }

  if (method === 'GET' && pathname.startsWith('/api/providers/')) {
    const id = decodeURIComponent(pathname.slice('/api/providers/'.length));
    const provider = db.providers.find((p) => p.id === id && !p.suspended);
    if (!provider) {
      throw new Error('Provider not found');
    }
    const category = db.categories.find((c) => c.id === provider.primaryCategoryId);
    const reviews = db.reviews
      .filter((r) => r.providerId === provider.id && !r.flagged)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      provider: {
        ...provider,
        categoryName: category?.name || 'Service',
      },
      reviews,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const name = cleanString(body.name, 80);
    const rawEmail = cleanString(body.email, 120).toLowerCase();
    const rawPhone = cleanString(body.phone, 30);
    const password = typeof body.password === 'string' ? body.password : '';
    const district = cleanString(body.district, 60) || 'Colombo';
    const city = cleanString(body.city, 80) || 'Colombo 05 (Havelock Town)';
    const requestedRole: UserRole = body.role === 'provider' ? 'provider' : 'customer';

    if (!name || name.length < 2) {
      throw new Error('Please enter your full name');
    }
    if (!isValidMobileNumber(rawPhone)) {
      throw new Error('Please enter a valid mobile number');
    }
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      throw new Error('Please enter a valid email address');
    }
    if (password.length < 6 || password.length > 128) {
      throw new Error('Password must be between 6 and 128 characters');
    }
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (db.users.some((u) => normalizePhoneNumber(u.phone) === normalizedPhone)) {
      throw new Error('An account with this mobile number already exists');
    }
    if (rawEmail && db.users.some((u) => u.email === rawEmail)) {
      throw new Error('An account with this email already exists');
    }

    const email = rawEmail;
    const formattedPhone = formatMobileNumber(rawPhone);
    const userId = createId('usr');
    const now = new Date().toISOString();
    const newUser: OfflineStoredUser = {
      id: userId,
      name,
      email,
      phone: formattedPhone,
      role: requestedRole,
      district,
      city,
      avatarUrl: '',
      phoneVerified: false,
      emailVerified: Boolean(email),
      suspended: false,
      favorites: [],
      recentSearches: [],
      blockedProviderIds: [],
      savedAddresses: [
        {
          id: createId('addr'),
          label: 'Home',
          district,
          city,
          addressNote: '',
          isDefault: true,
        },
      ],
      preferences: defaultCustomerPreferences(),
      passwordDigest: createDigest(password),
      passwordUpdatedAt: now,
      lastPasswordMethod: 'registration',
      passwordHistory: [
        {
          id: createId('pw'),
          method: 'registration',
          timestamp: now,
          actorLabel: 'Account registered',
        },
      ],
      createdAt: now,
    };

    db.users.push(newUser);

    let providerProfile: ProviderProfile | null = null;
    if (requestedRole === 'provider') {
      const distInfo = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];
      const businessName = cleanString(body.businessName, 100) || name;
      const primaryCategoryId = cleanString(body.primaryCategoryId, 60) || db.categories[0]?.id || 'cat-home';
      const subcategories = Array.isArray(body.subcategories)
        ? body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean).slice(0, 6)
        : ['Home Maintenance'];
      providerProfile = {
        id: createId('prov'),
        userId,
        displayName: name,
        businessName,
        tagline: cleanString(body.tagline, 140) || `Service professional in ${district}`,
        bio:
          cleanString(body.bio, 1000) ||
          `Experienced service provider offering ${subcategories.join(', ')} in ${city}, ${district}.`,
        profilePhoto: '',
        coverPhoto: '',
        primaryCategoryId,
        subcategories: subcategories.length > 0 ? subcategories : ['Home Maintenance'],
        skills: subcategories.slice(0, 4),
        experienceYears: Math.max(0, Math.min(50, Number(body.experienceYears) || 2)),
        district,
        city,
        coverageDistricts: [district],
        lat: distInfo.lat,
        lng: distInfo.lng,
        startingPriceLkr: Math.max(500, Math.min(1000000, Number(body.startingPriceLkr) || 2500)),
        priceUnit: 'per visit',
        availabilityStatus: 'available',
        workingHours: 'Mon–Sat · 8:00 AM – 6:00 PM',
        portfolio: [],
        isVerified: false,
        idVerified: false,
        isFeatured: false,
        ratingAverage: 0,
        reviewCount: 0,
        completedJobsCount: 0,
        responseTimeLabel: 'New on tasco',
        phone: newUser.phone,
        email,
        suspended: false,
        createdAt: now,
      };
      db.providers.push(providerProfile);
    }

    addNotification(
      db,
      userId,
      'Welcome to tasco',
      requestedRole === 'provider'
        ? 'Your service provider profile is saved locally. Complete your portfolio and publish details from your dashboard.'
        : 'Your tasco account is ready on this device. Search service professionals across Sri Lanka anytime, even offline.',
      'system'
    );

    saveOfflineDb(db);
    const outToken = issueOfflineToken(userId, requestedRole, email || normalizedPhone);
    return {
      token: outToken,
      user: toPublicUser(newUser),
      providerProfile,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const rawPhone = cleanString(body.phone, 30);
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const password = typeof body.password === 'string' ? body.password : '';
    const user = normalizedPhone
      ? db.users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone)
      : undefined;
    if (!user || user.passwordDigest !== createDigest(password)) {
      throw new Error('Invalid mobile number or password on this device');
    }
    if (user.suspended) {
      throw new Error('This account has been suspended. Please contact support.');
    }
    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const outToken = issueOfflineToken(user.id, user.role, user.email || normalizedPhone);
    return {
      token: outToken,
      user: toPublicUser(user),
      providerProfile,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password/request-otp') {
    const rawPhone = cleanString(body.phone, 30);
    if (!isValidMobileNumber(rawPhone)) {
      throw new Error('Please enter a valid mobile number (e.g., 077 123 4567)');
    }
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const user = db.users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone);
    if (!user) {
      throw new Error('No account found with this mobile number on this device');
    }
    if (user.suspended) {
      throw new Error('This account has been suspended. Please contact support.');
    }
    return issueOfflineOtp(rawPhone, 'password_reset') as T;
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password/reset') {
    const rawPhone = cleanString(body.phone, 30);
    const otp = cleanString(body.otp, 12);
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (!isValidMobileNumber(rawPhone)) {
      throw new Error('Please enter a valid mobile number');
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new Error('New password must be between 6 and 128 characters');
    }
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const user = db.users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone);
    if (!user) {
      throw new Error('No account found with this mobile number');
    }
    verifyOfflineOtp(rawPhone, otp, 'password_reset');
    user.passwordDigest = createDigest(newPassword);
    user.phoneVerified = true;
    appendPasswordSecurityEvent(user, 'otp_reset', 'Mobile OTP password reset');
    addNotification(
      db,
      user.id,
      'Password updated',
      'Your tasco account password was reset using OTP verification.',
      'system'
    );
    saveOfflineDb(db);
    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const outToken = issueOfflineToken(user.id, user.role, user.email || normalizedPhone);
    return {
      ok: true,
      token: outToken,
      user: toPublicUser(user),
      providerProfile,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const session = requireUserAuth();
    if (session.role === 'admin') {
      return {
        user: {
          id: 'admin',
          name: db.adminName || 'tasco Administrator',
          email: db.adminEmail || 'admin@tasco.lk',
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
        providerProfile: null,
        notifications: [],
      } as T;
    }

    const user = db.users.find((u) => u.id === session.userId);
    if (!user) {
      throw new Error('User not found');
    }
    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const notifications = db.notifications.filter((n) => n.userId === user.id).slice(0, 40);
    return {
      user: toPublicUser(user),
      providerProfile,
      notifications,
    } as T;
  }

  if (method === 'PATCH' && pathname === '/api/account/profile') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const name = cleanString(body.name, 80);
    const rawPhone = cleanString(body.phone, 30);
    const rawEmail = cleanString(body.email, 120).toLowerCase();
    const district = cleanString(body.district, 60);
    const city = cleanString(body.city, 80);
    if (name && name.length >= 2) user.name = name;
    if (rawPhone) {
      if (!isValidMobileNumber(rawPhone)) throw new Error('Please enter a valid mobile number');
      const nextNorm = normalizePhoneNumber(rawPhone);
      if (db.users.some((u) => u.id !== user.id && normalizePhoneNumber(u.phone) === nextNorm)) {
        throw new Error('This mobile number is already linked to another account');
      }
      if (normalizePhoneNumber(user.phone) !== nextNorm) user.phoneVerified = false;
      user.phone = formatMobileNumber(rawPhone);
    }
    if (typeof body.email === 'string') {
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        throw new Error('Please enter a valid email address');
      }
      user.email = rawEmail;
      user.emailVerified = Boolean(rawEmail);
    }
    if (district) user.district = district;
    if (city) user.city = city;
    if (isValidImageString(body.avatarUrl)) {
      user.avatarUrl = body.avatarUrl;
    }
    if (Array.isArray(body.savedAddresses)) {
      user.savedAddresses = sanitizeSavedAddresses(body.savedAddresses);
    }
    if (body.preferences && typeof body.preferences === 'object') {
      user.preferences = sanitizeCustomerPreferences(body.preferences, user.preferences);
    }
    saveOfflineDb(db);
    return { user: toPublicUser(user) } as T;
  }

  if (method === 'POST' && pathname === '/api/account/phone-otp/request') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const targetPhone = cleanString(body.phone, 30) || user.phone;
    if (!isValidMobileNumber(targetPhone)) throw new Error('Please enter a valid mobile number');
    return issueOfflineOtp(targetPhone, 'phone_verify') as T;
  }

  if (method === 'POST' && pathname === '/api/account/phone-otp/verify') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const targetPhone = cleanString(body.phone, 30) || user.phone;
    const otp = cleanString(body.otp, 12);
    verifyOfflineOtp(targetPhone, otp, 'phone_verify');
    user.phone = formatMobileNumber(targetPhone);
    user.phoneVerified = true;
    saveOfflineDb(db);
    return { user: toPublicUser(user) } as T;
  }

  if (method === 'POST' && pathname === '/api/account/change-password') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (user.passwordDigest !== createDigest(currentPassword)) {
      throw new Error('Current password is incorrect');
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new Error('New password must be between 6 and 128 characters');
    }
    user.passwordDigest = createDigest(newPassword);
    appendPasswordSecurityEvent(user, 'self_change', 'Updated in Account Settings');
    addNotification(
      db,
      user.id,
      'Password changed',
      'Your tasco account password was updated from Account Settings.',
      'system'
    );
    saveOfflineDb(db);
    return { ok: true } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/account/favorites/')) {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const pid = decodeURIComponent(pathname.slice('/api/account/favorites/'.length));
    if (!db.providers.some((p) => p.id === pid)) {
      throw new Error('Provider not found');
    }
    if (user.favorites.includes(pid)) {
      user.favorites = user.favorites.filter((id) => id !== pid);
    } else {
      user.favorites.push(pid);
    }
    saveOfflineDb(db);
    return { favorites: user.favorites } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/account/block/')) {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const pid = decodeURIComponent(pathname.slice('/api/account/block/'.length));
    if (user.blockedProviderIds.includes(pid)) {
      user.blockedProviderIds = user.blockedProviderIds.filter((id) => id !== pid);
    } else {
      user.blockedProviderIds.push(pid);
    }
    saveOfflineDb(db);
    return { blockedProviderIds: user.blockedProviderIds } as T;
  }

  if (method === 'POST' && pathname === '/api/account/search-history') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    const query = cleanString(body.query, 100);
    if (query) {
      user.recentSearches = [query, ...user.recentSearches.filter((q) => q !== query)].slice(0, 8);
      saveOfflineDb(db);
    }
    return { recentSearches: user.recentSearches } as T;
  }

  if (method === 'DELETE' && pathname === '/api/account/search-history') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    user.recentSearches = [];
    saveOfflineDb(db);
    return { recentSearches: [] } as T;
  }

  if (method === 'POST' && pathname === '/api/provider/profile') {
    const session = requireUserAuth();
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) throw new Error('Account not found');
    if (user.role === 'customer') {
      user.role = 'provider';
    }

    const district = cleanString(body.district, 60) || user.district;
    const distInfo = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];
    const displayName = cleanString(body.displayName, 80) || user.name;
    const businessName = cleanString(body.businessName, 100) || displayName;
    const tagline = cleanString(body.tagline, 140);
    const bio = cleanString(body.bio, 1200);
    const primaryCategoryId = cleanString(body.primaryCategoryId, 60) || db.categories[0]?.id || 'cat-home';
    const subcategories = Array.isArray(body.subcategories)
      ? body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean).slice(0, 8)
      : ['Home Maintenance'];
    const skills = Array.isArray(body.skills)
      ? body.skills.map((s: unknown) => cleanString(s, 50)).filter(Boolean).slice(0, 10)
      : [];
    const coverageDistricts = Array.isArray(body.coverageDistricts)
      ? body.coverageDistricts.map((s: unknown) => cleanString(s, 60)).filter(Boolean).slice(0, 25)
      : [district];
    const city = cleanString(body.city, 80) || user.city;
    const experienceYears = Math.max(0, Math.min(60, Number(body.experienceYears) || 1));
    const startingPriceLkr = Math.max(250, Math.min(5000000, Number(body.startingPriceLkr) || 2500));
    const validUnits = ['per visit', 'per hour', 'per day', 'per project'] as const;
    const priceUnit = validUnits.includes(body.priceUnit) ? body.priceUnit : 'per visit';
    const validAvailability = ['available', 'busy', 'by_appointment'] as const;
    const availabilityStatus = validAvailability.includes(body.availabilityStatus)
      ? body.availabilityStatus
      : 'available';
    const workingHours = cleanString(body.workingHours, 80) || 'Mon–Sat · 8:00 AM – 6:00 PM';
    const phone = cleanString(body.phone, 30) || user.phone;

    let provider = db.providers.find((p) => p.userId === user.id);
    if (!provider) {
      provider = {
        id: createId('prov'),
        userId: user.id,
        displayName,
        businessName,
        tagline: tagline || `Reliable professional in ${district}`,
        bio: bio || `Providing ${subcategories.join(', ')} services in ${city}.`,
        profilePhoto: isValidImageString(body.profilePhoto) ? body.profilePhoto : '',
        coverPhoto: isValidImageString(body.coverPhoto) ? body.coverPhoto : '',
        primaryCategoryId,
        subcategories,
        skills,
        experienceYears,
        district,
        city,
        coverageDistricts,
        lat: distInfo.lat,
        lng: distInfo.lng,
        startingPriceLkr,
        priceUnit,
        availabilityStatus,
        workingHours,
        portfolio: [],
        isVerified: false,
        idVerified: false,
        isFeatured: false,
        ratingAverage: 0,
        reviewCount: 0,
        completedJobsCount: 0,
        responseTimeLabel: 'New on tasco',
        phone,
        email: user.email,
        suspended: false,
        createdAt: new Date().toISOString(),
      };
      db.providers.push(provider);
    } else {
      provider.displayName = displayName;
      provider.businessName = businessName;
      if (tagline) provider.tagline = tagline;
      if (bio) provider.bio = bio;
      provider.primaryCategoryId = primaryCategoryId;
      if (subcategories.length > 0) provider.subcategories = subcategories;
      provider.skills = skills;
      provider.experienceYears = experienceYears;
      provider.district = district;
      provider.city = city;
      provider.coverageDistricts = coverageDistricts.length > 0 ? coverageDistricts : [district];
      provider.lat = distInfo.lat;
      provider.lng = distInfo.lng;
      provider.startingPriceLkr = startingPriceLkr;
      provider.priceUnit = priceUnit;
      provider.availabilityStatus = availabilityStatus;
      provider.workingHours = workingHours;
      provider.phone = phone;
      if (isValidImageString(body.profilePhoto)) provider.profilePhoto = body.profilePhoto;
      if (isValidImageString(body.coverPhoto)) provider.coverPhoto = body.coverPhoto;
    }

    if (Array.isArray(body.portfolio)) {
      provider.portfolio = body.portfolio
        .slice(0, 8)
        .filter((item: any) => item && typeof item.title === 'string' && isValidImageString(item.imageUrl))
        .map((item: any) => ({
          id: cleanString(item.id, 60) || createId('pf'),
          title: cleanString(item.title, 80),
          imageUrl: item.imageUrl,
          caption: cleanString(item.caption, 200),
        }));
    }

    saveOfflineDb(db);
    const outToken = issueOfflineToken(user.id, user.role, user.email);
    return { providerProfile: provider, user: toPublicUser(user), token: outToken } as T;
  }

  if (method === 'GET' && pathname === '/api/requests') {
    const session = requireUserAuth();
    const myProvider = db.providers.find((p) => p.userId === session.userId);
    const items = db.requests
      .filter(
        (r) =>
          r.customerId === session.userId ||
          (myProvider ? r.providerId === myProvider.id : false)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { requests: items } as T;
  }

  if (method === 'POST' && pathname === '/api/requests') {
    const session = requireUserAuth();
    const customer = db.users.find((u) => u.id === session.userId);
    if (!customer) throw new Error('Customer account not found');

    const providerId = cleanString(body.providerId, 80);
    const provider = db.providers.find((p) => p.id === providerId && !p.suspended);
    if (!provider) throw new Error('Selected provider was not found');
    if (provider.userId === customer.id) {
      throw new Error('You cannot book your own provider profile');
    }

    const title = cleanString(body.title, 120);
    const description = cleanString(body.description, 1500);
    const subcategory = cleanString(body.subcategory, 80) || provider.subcategories[0] || 'General';
    const district = cleanString(body.district, 60) || customer.district;
    const city = cleanString(body.city, 80) || customer.city;
    const addressNote = cleanString(body.addressNote, 240);
    const preferredDate = cleanString(body.preferredDate, 30);
    const preferredTime = cleanString(body.preferredTime, 40);
    const additionalRequirements = cleanString(body.additionalRequirements, 500);
    const referencePhotos = sanitizeImageArray(body.referencePhotos, 4);

    if (!title || title.length < 3) {
      throw new Error('Please include a short title for your service request');
    }
    if (!description || description.length < 10) {
      throw new Error('Please describe the job details (at least 10 characters)');
    }
    if (!preferredDate) {
      throw new Error('Please select a preferred date');
    }

    const cat = db.categories.find((c) => c.id === provider.primaryCategoryId);
    const now = new Date().toISOString();
    const newReq: ServiceRequest = {
      id: `req-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
      customerId: customer.id,
      customerName: customer.name,
      providerId: provider.id,
      providerName: provider.businessName || provider.displayName,
      categoryName: cat?.name || 'Service',
      subcategory,
      title,
      description,
      district,
      city,
      addressNote,
      preferredDate,
      preferredTime: preferredTime || 'Morning (8:00 AM – 12:00 PM)',
      referencePhotos,
      additionalRequirements,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    db.requests.unshift(newReq);
    addNotification(
      db,
      provider.userId,
      `New request: ${title}`,
      `${customer.name} in ${city}, ${district} requested ${subcategory} for ${preferredDate}.`,
      'request',
      newReq.id
    );
    saveOfflineDb(db);
    return { request: newReq } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/requests/') && pathname.endsWith('/respond')) {
    const session = requireUserAuth();
    const id = decodeURIComponent(
      pathname.slice('/api/requests/'.length, pathname.length - '/respond'.length)
    );
    const provider = db.providers.find((p) => p.userId === session.userId);
    if (!provider) throw new Error('Provider profile required');

    const item = db.requests.find((r) => r.id === id && r.providerId === provider.id);
    if (!item) throw new Error('Service request not found');
    if (item.status === 'completed' || item.status === 'cancelled') {
      throw new Error('Closed requests cannot be modified');
    }

    const action = cleanString(body.action, 30);
    const note = cleanString(body.note, 500);
    const now = new Date().toISOString();

    if (action === 'accept') {
      item.status = 'accepted';
      if (note) item.providerNote = note;
      addNotification(
        db,
        item.customerId,
        `Request accepted by ${provider.businessName}`,
        `Your request "${item.title}" was accepted. Confirm the booking to lock your slot.`,
        'booking',
        item.id
      );
    } else if (action === 'reject') {
      item.status = 'rejected';
      item.providerNote = note || 'Provider unavailable for this slot.';
      addNotification(
        db,
        item.customerId,
        `Update on "${item.title}"`,
        `${provider.businessName} could not take this request.`,
        'request',
        item.id
      );
    } else if (action === 'quote') {
      const amountLkr = Number(body.amountLkr);
      const breakdown = cleanString(body.breakdown, 600);
      const estimatedDuration = cleanString(body.estimatedDuration, 80) || '2–3 hours';
      const validUntil = cleanString(body.validUntil, 30) || item.preferredDate;
      if (!Number.isFinite(amountLkr) || amountLkr < 100) {
        throw new Error('Please enter a valid quotation amount in LKR');
      }
      item.status = 'quoted';
      item.quotation = {
        amountLkr: Math.round(amountLkr),
        breakdown: breakdown || 'Standard labour and inspection fee',
        estimatedDuration,
        validUntil,
        createdAt: now,
      };
      if (note) item.providerNote = note;
      addNotification(
        db,
        item.customerId,
        `Quotation received: LKR ${Math.round(amountLkr).toLocaleString()}`,
        `${provider.businessName} sent a quotation for "${item.title}".`,
        'quote',
        item.id
      );
    } else if (action === 'propose_time') {
      const date = cleanString(body.date, 30);
      const time = cleanString(body.time, 40);
      if (!date || !time) {
        throw new Error('Please provide both alternative date and time');
      }
      item.status = 'alternative_proposed';
      item.proposedAlternative = { date, time, note };
      addNotification(
        db,
        item.customerId,
        'Alternative time suggested',
        `${provider.businessName} proposed ${date} (${time}) for "${item.title}".`,
        'request',
        item.id
      );
    } else if (action === 'complete') {
      if (item.status !== 'confirmed' && item.status !== 'accepted') {
        throw new Error('Only confirmed bookings can be marked completed');
      }
      item.status = 'completed';
      provider.completedJobsCount += 1;
      addNotification(
        db,
        item.customerId,
        `Service completed: ${item.title}`,
        `${provider.businessName} marked this booking completed. You can now leave a verified rating and review.`,
        'review',
        item.id
      );
    } else {
      throw new Error('Unsupported provider action');
    }

    item.updatedAt = now;
    saveOfflineDb(db);
    return { request: item } as T;
  }

  if (
    method === 'PATCH' &&
    pathname.startsWith('/api/requests/') &&
    pathname.endsWith('/customer-action')
  ) {
    const session = requireUserAuth();
    const id = decodeURIComponent(
      pathname.slice('/api/requests/'.length, pathname.length - '/customer-action'.length)
    );
    const item = db.requests.find((r) => r.id === id && r.customerId === session.userId);
    if (!item) throw new Error('Service request not found');

    const provider = db.providers.find((p) => p.id === item.providerId);
    const action = cleanString(body.action, 30);
    const now = new Date().toISOString();

    if (action === 'confirm') {
      if (!['quoted', 'accepted', 'alternative_proposed'].includes(item.status)) {
        throw new Error('This request is not awaiting confirmation');
      }
      if (item.status === 'alternative_proposed' && item.proposedAlternative) {
        item.preferredDate = item.proposedAlternative.date;
        item.preferredTime = item.proposedAlternative.time;
      }
      item.status = 'confirmed';
      if (provider) {
        addNotification(
          db,
          provider.userId,
          `Booking confirmed: ${item.title}`,
          `${item.customerName} confirmed the booking for ${item.preferredDate} (${item.preferredTime}).`,
          'booking',
          item.id
        );
      }
    } else if (action === 'complete') {
      if (item.status !== 'confirmed') {
        throw new Error('Only confirmed bookings can be marked completed');
      }
      item.status = 'completed';
      if (provider) {
        provider.completedJobsCount += 1;
        addNotification(
          db,
          provider.userId,
          'Job marked completed',
          `${item.customerName} marked "${item.title}" as completed.`,
          'booking',
          item.id
        );
      }
    } else if (action === 'cancel') {
      if (item.status === 'completed') {
        throw new Error('Completed bookings cannot be cancelled');
      }
      item.status = 'cancelled';
      if (provider) {
        addNotification(
          db,
          provider.userId,
          'Request cancelled',
          `${item.customerName} cancelled "${item.title}".`,
          'request',
          item.id
        );
      }
    } else {
      throw new Error('Unsupported action');
    }

    item.updatedAt = now;
    saveOfflineDb(db);
    return { request: item } as T;
  }

  if (method === 'GET' && pathname === '/api/messages') {
    const session = requireUserAuth();
    const myProvider = db.providers.find((p) => p.userId === session.userId);
    const mine = db.messages
      .filter(
        (m) =>
          m.senderId === session.userId ||
          m.recipientId === session.userId ||
          m.customerId === session.userId ||
          (myProvider ? m.providerId === myProvider.id : false)
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { messages: mine } as T;
  }

  if (method === 'POST' && pathname === '/api/messages') {
    const session = requireUserAuth();
    const sender = db.users.find((u) => u.id === session.userId);
    if (!sender) throw new Error('Sender account not found');
    const providerId = cleanString(body.providerId, 80);
    const provider = db.providers.find((p) => p.id === providerId);
    if (!provider) throw new Error('Provider not found');

    const requestId = cleanString(body.requestId, 80) || undefined;
    const text = cleanString(body.text, 1200);
    const imageUrl = isValidImageString(body.imageUrl) ? body.imageUrl : undefined;
    if (!text && !imageUrl) {
      throw new Error('Message text or image is required');
    }

    const isProviderSender = provider.userId === sender.id;
    let customerId = sender.id;
    let recipientId = provider.userId;

    if (isProviderSender) {
      const targetCustomerId = cleanString(body.customerId, 80);
      if (!targetCustomerId) throw new Error('Customer ID required for provider reply');
      customerId = targetCustomerId;
      recipientId = targetCustomerId;
    }

    const conversationId = requestId ? `req:${requestId}` : `direct:${customerId}:${provider.id}`;
    const msg: BookingMessage = {
      id: createId('msg'),
      conversationId,
      requestId,
      providerId: provider.id,
      customerId,
      senderId: sender.id,
      senderName: isProviderSender ? provider.businessName : sender.name,
      senderRole: isProviderSender ? 'provider' : 'customer',
      recipientId,
      text,
      imageUrl,
      createdAt: new Date().toISOString(),
    };

    db.messages.push(msg);
    addNotification(
      db,
      recipientId,
      `New message from ${msg.senderName}`,
      text ? text.slice(0, 120) : 'Sent an image attachment.',
      'message',
      conversationId
    );
    saveOfflineDb(db);
    return { message: msg } as T;
  }

  if (method === 'POST' && pathname === '/api/reviews') {
    const session = requireUserAuth();
    const customer = db.users.find((u) => u.id === session.userId);
    if (!customer) throw new Error('Customer account not found');

    const requestId = cleanString(body.requestId, 80);
    const booking = db.requests.find(
      (r) => r.id === requestId && r.customerId === customer.id && r.status === 'completed'
    );
    if (!booking) {
      throw new Error('Only customers with a completed service booking can submit a verified review');
    }
    if (db.reviews.some((r) => r.requestId === requestId && r.customerId === customer.id)) {
      throw new Error('You have already reviewed this completed booking');
    }

    const rating = Math.round(Number(body.rating));
    const comment = cleanString(body.comment, 1000);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      throw new Error('Rating must be between 1 and 5 stars');
    }
    if (comment.length < 5) {
      throw new Error('Please write a short review (at least 5 characters)');
    }

    const review: ReviewItem = {
      id: createId('rev'),
      requestId,
      providerId: booking.providerId,
      customerId: customer.id,
      customerName: customer.name,
      rating,
      comment,
      verifiedBooking: true,
      flagged: false,
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);
    recalculateProviderRating(db, booking.providerId);

    const provider = db.providers.find((p) => p.id === booking.providerId);
    if (provider) {
      addNotification(
        db,
        provider.userId,
        `New ${rating}-star review`,
        `${customer.name} reviewed "${booking.title}".`,
        'review',
        review.id
      );
    }

    saveOfflineDb(db);
    return { review } as T;
  }

  if (method === 'PATCH' && pathname === '/api/notifications/read') {
    const session = requireUserAuth();
    const id = cleanString(body.id, 80);
    for (const n of db.notifications) {
      if (n.userId === session.userId && (!id || n.id === id)) {
        n.read = true;
      }
    }
    saveOfflineDb(db);
    return { ok: true } as T;
  }

  if (method === 'POST' && pathname === '/api/reports') {
    const session = requireUserAuth();
    const reporter = db.users.find((u) => u.id === session.userId);
    if (!reporter) throw new Error('Account not found');

    const validTargets = ['provider', 'customer', 'review', 'platform'] as const;
    const targetType = validTargets.includes(body.targetType) ? body.targetType : 'platform';
    const targetId = cleanString(body.targetId, 80) || 'platform';
    const targetName = cleanString(body.targetName, 120) || 'Platform Support';
    const reason = cleanString(body.reason, 120);
    const details = cleanString(body.details, 1000);
    if (!reason || !details) {
      throw new Error('Please include both a reason and details');
    }

    const report: SupportReport = {
      id: `rep-${Math.random().toString(36).slice(2, 10)}`,
      reporterId: reporter.id,
      reporterName: reporter.name,
      targetType,
      targetId,
      targetName,
      reason,
      details,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    saveOfflineDb(db);
    return { report } as T;
  }

  // Admin endpoints (offline mode)
  if (method === 'GET' && pathname === '/api/admin/status') {
    return { envConfigured: false, claimed: Boolean(db.adminDigest) } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/claim') {
    if (db.adminDigest) {
      throw new Error('Admin access is already configured');
    }
    const name = cleanString(body.name, 80) || 'tasco Administrator';
    const email = cleanString(body.email, 120).toLowerCase() || 'admin@tasco.lk';
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8 || password.length > 128) {
      throw new Error('Admin password must be between 8 and 128 characters');
    }
    db.adminName = name;
    db.adminEmail = email;
    db.adminDigest = createDigest(password);
    saveOfflineDb(db);
    const outToken = issueOfflineToken('admin', 'admin', email);
    return { token: outToken, email, name } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/login') {
    const password = typeof body.password === 'string' ? body.password : '';
    if (!db.adminDigest) {
      throw new Error('Admin access has not been claimed yet');
    }
    if (createDigest(password) !== db.adminDigest) {
      throw new Error('Invalid administrator password');
    }
    const outToken = issueOfflineToken('admin', 'admin', db.adminEmail || 'admin@tasco.lk');
    return {
      token: outToken,
      email: db.adminEmail || 'admin@tasco.lk',
      name: db.adminName || 'tasco Administrator',
    } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/overview') {
    requireAdminAuth();
    return {
      stats: {
        totalUsers: db.users.length,
        totalCustomers: db.users.filter((u) => u.role === 'customer').length,
        totalProviders: db.providers.length,
        verifiedProviders: db.providers.filter((p) => p.isVerified).length,
        totalRequests: db.requests.length,
        completedBookings: db.requests.filter((r) => r.status === 'completed').length,
        openReports: db.reports.filter((r) => r.status !== 'resolved').length,
      },
      users: db.users.map(toPublicUser),
      providers: db.providers,
      categories: db.categories,
      requests: db.requests,
      reviews: db.reviews,
      reports: db.reports,
      announcements: db.announcements,
      homepageConfig: db.homepageConfig,
    } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/providers/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/providers/'.length));
    const provider = db.providers.find((p) => p.id === id);
    if (!provider) throw new Error('Provider not found');
    if (typeof body.isVerified === 'boolean') {
      provider.isVerified = body.isVerified;
      addNotification(
        db,
        provider.userId,
        provider.isVerified ? 'Provider verification approved' : 'Verification status updated',
        provider.isVerified
          ? 'Your tasco provider profile now displays a Verified badge to customers.'
          : 'Your verification badge was updated by an administrator.',
        'system'
      );
    }
    if (typeof body.idVerified === 'boolean') provider.idVerified = body.idVerified;
    if (typeof body.isFeatured === 'boolean') provider.isFeatured = body.isFeatured;
    if (typeof body.suspended === 'boolean') provider.suspended = body.suspended;
    saveOfflineDb(db);
    return { provider } as T;
  }

  if (method === 'GET' && pathname.startsWith('/api/admin/users/') && pathname.endsWith('/details')) {
    requireAdminAuth();
    const id = decodeURIComponent(
      pathname.slice('/api/admin/users/'.length, -'/details'.length)
    );
    const user = db.users.find((u) => u.id === id);
    if (!user) throw new Error('User not found');

    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const transactions = db.requests
      .filter(
        (r) =>
          r.customerId === user.id ||
          (providerProfile ? r.providerId === providerProfile.id : false)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const totalQuotedLkr = transactions.reduce(
      (sum, r) => sum + (r.quotation?.amountLkr || 0),
      0
    );
    const completedValueLkr = transactions
      .filter((r) => r.status === 'completed')
      .reduce((sum, r) => sum + (r.quotation?.amountLkr || 0), 0);

    const messageCount = db.messages.filter(
      (m) =>
        m.senderId === user.id ||
        m.recipientId === user.id ||
        m.customerId === user.id ||
        (providerProfile ? m.providerId === providerProfile.id : false)
    ).length;

    const reviews = db.reviews
      .filter(
        (rev) =>
          rev.customerId === user.id ||
          (providerProfile ? rev.providerId === providerProfile.id : false)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const reports = db.reports
      .filter(
        (rep) =>
          rep.reporterId === user.id ||
          rep.targetId === user.id ||
          (providerProfile ? rep.targetId === providerProfile.id : false)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      user: toPublicUser(user),
      providerProfile,
      securityDetails: {
        algorithm: 'Local salted digest (one-way)',
        passwordUpdatedAt: user.passwordUpdatedAt || user.createdAt,
        lastPasswordMethod: user.lastPasswordMethod || 'registration',
        passwordHistory: user.passwordHistory || [
          {
            id: 'pw-initial',
            method: 'registration',
            timestamp: user.createdAt,
            actorLabel: 'Account registered',
          },
        ],
        phoneVerified: user.phoneVerified,
        emailVerified: user.emailVerified,
        suspended: user.suspended,
      },
      transactionSummary: {
        totalRequests: transactions.length,
        activeRequests: transactions.filter((r) =>
          ['pending', 'quoted', 'alternative_proposed', 'accepted'].includes(r.status)
        ).length,
        confirmedBookings: transactions.filter((r) => r.status === 'confirmed').length,
        completedBookings: transactions.filter((r) => r.status === 'completed').length,
        cancelledBookings: transactions.filter((r) =>
          ['cancelled', 'rejected'].includes(r.status)
        ).length,
        totalQuotedLkr,
        completedValueLkr,
        messageCount,
        reviewCount: reviews.length,
      },
      transactions,
      reviews,
      reports,
    } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/admin/users/') && pathname.endsWith('/reset-password')) {
    requireAdminAuth();
    const id = decodeURIComponent(
      pathname.slice('/api/admin/users/'.length, -'/reset-password'.length)
    );
    const user = db.users.find((u) => u.id === id);
    if (!user) throw new Error('User not found');

    const requestedPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const generateTemp = body.generate === true;
    let assignedPassword = requestedPassword;
    if (generateTemp) {
      const bytes = new Uint32Array(1);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        crypto.getRandomValues(bytes);
      } else {
        bytes[0] = Math.floor(Math.random() * 900000);
      }
      assignedPassword = `tasco-${100000 + (bytes[0] % 900000)}`;
    }
    if (assignedPassword.length < 6 || assignedPassword.length > 128) {
      throw new Error('Password must be between 6 and 128 characters');
    }

    user.passwordDigest = createDigest(assignedPassword);
    appendPasswordSecurityEvent(user, 'admin_reset', 'Reset by Administrator');
    addNotification(
      db,
      user.id,
      'Password reset by administrator',
      'An administrator issued a new password for your tasco account. You can sign in and change it anytime in Account Settings.',
      'system'
    );
    saveOfflineDb(db);
    return {
      ok: true,
      assignedPassword,
      user: toPublicUser(user),
    } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/users/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/users/'.length));
    const user = db.users.find((u) => u.id === id);
    if (!user) throw new Error('User not found');
    if (typeof body.suspended === 'boolean') user.suspended = body.suspended;
    saveOfflineDb(db);
    return { user: toPublicUser(user) } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/categories') {
    requireAdminAuth();
    const name = cleanString(body.name, 80);
    const description = cleanString(body.description, 240);
    const subcategories = Array.isArray(body.subcategories)
      ? body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean)
      : [];
    if (!name) throw new Error('Category name is required');
    const category: CategoryItem = {
      id: `cat-${Math.random().toString(36).slice(2, 8)}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: description || `${name} professionals across Sri Lanka.`,
      featured: Boolean(body.featured),
      subcategories,
    };
    db.categories.push(category);
    saveOfflineDb(db);
    return { category } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/categories/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/categories/'.length));
    const cat = db.categories.find((c) => c.id === id);
    if (!cat) throw new Error('Category not found');
    const name = cleanString(body.name, 80);
    const description = cleanString(body.description, 240);
    if (name) cat.name = name;
    if (description) cat.description = description;
    if (typeof body.featured === 'boolean') cat.featured = body.featured;
    if (Array.isArray(body.subcategories)) {
      cat.subcategories = body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean);
    }
    saveOfflineDb(db);
    return { category: cat } as T;
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/categories/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/categories/'.length));
    db.categories = db.categories.filter((c) => c.id !== id);
    saveOfflineDb(db);
    return { ok: true } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/reviews/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/reviews/'.length));
    const rev = db.reviews.find((r) => r.id === id);
    if (!rev) throw new Error('Review not found');
    if (typeof body.flagged === 'boolean') {
      rev.flagged = body.flagged;
      recalculateProviderRating(db, rev.providerId);
    }
    saveOfflineDb(db);
    return { review: rev } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/reports/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/reports/'.length));
    const rep = db.reports.find((r) => r.id === id);
    if (!rep) throw new Error('Report not found');
    if (body.status === 'open' || body.status === 'investigating' || body.status === 'resolved') {
      rep.status = body.status;
    }
    saveOfflineDb(db);
    return { report: rep } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/announcements') {
    requireAdminAuth();
    const title = cleanString(body.title, 100);
    const message = cleanString(body.message, 320);
    if (!title || !message) throw new Error('Title and message are required');
    const ann: PlatformAnnouncement = {
      id: `ann-${Math.random().toString(36).slice(2, 8)}`,
      title,
      message,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(ann);
    saveOfflineDb(db);
    return { announcement: ann } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/announcements/')) {
    requireAdminAuth();
    const id = decodeURIComponent(pathname.slice('/api/admin/announcements/'.length));
    const ann = db.announcements.find((a) => a.id === id);
    if (!ann) throw new Error('Announcement not found');
    if (typeof body.active === 'boolean') ann.active = body.active;
    saveOfflineDb(db);
    return { announcement: ann } as T;
  }

  if (method === 'PATCH' && pathname === '/api/admin/homepage') {
    requireAdminAuth();
    const heroHeadline = cleanString(body.heroHeadline, 120);
    const heroSubheadline = cleanString(body.heroSubheadline, 260);
    if (heroHeadline) db.homepageConfig.heroHeadline = heroHeadline;
    if (heroSubheadline) db.homepageConfig.heroSubheadline = heroSubheadline;
    if (Array.isArray(body.frequentlyRequested)) {
      db.homepageConfig.frequentlyRequested = body.frequentlyRequested
        .map((s: unknown) => cleanString(s, 60))
        .filter(Boolean)
        .slice(0, 8);
    }
    saveOfflineDb(db);
    return { homepageConfig: db.homepageConfig } as T;
  }

  throw new Error(`Unsupported offline endpoint: ${method} ${pathname}`);
}
