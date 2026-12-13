import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import {
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  issueSessionToken,
  verifyEnvPasscode,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import { issueMobileOtp, verifyMobileOtp } from './server/otp.ts';
import { dbSession, isEdge, isProduction, loadDb, recalculateProviderRating, saveDb, toPublicUser } from './server/store.ts';
import { formatMobileNumber, isValidMobileNumber, normalizePhoneNumber } from './shared/phone.ts';
import { calculateDistanceKm, SRI_LANKA_DISTRICTS } from './shared/sriLankaLocations.ts';
import type {
  BookingMessage,
  CategoryItem,
  CustomerPreferences,
  NotificationItem,
  PasswordSecurityEvent,
  PlatformAnnouncement,
  ProviderProfile,
  ReviewItem,
  SavedAddress,
  ServiceRequest,
  SupportReport,
  UserRole,
} from './shared/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
// Origins used by the installed Android / iOS app
const APP_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost'];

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
    .map((item) => {
      const label = cleanString(item.label, 40) || 'Address';
      const district = cleanString(item.district, 60) || 'Colombo';
      const city = cleanString(item.city, 80) || 'Colombo 05 (Havelock Town)';
      const addressNote = cleanString(item.addressNote, 240);
      return {
        id: cleanString(item.id, 60) || `addr-${crypto.randomUUID().slice(0, 8)}`,
        label,
        district,
        city,
        addressNote,
        isDefault: Boolean(item.isDefault),
      };
    });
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

function appendPasswordSecurityEvent(
  user: {
    passwordUpdatedAt?: string;
    lastPasswordMethod?: PasswordSecurityEvent['method'];
    passwordHistory?: PasswordSecurityEvent[];
  },
  method: PasswordSecurityEvent['method'],
  actorLabel: string
): void {
  const now = new Date().toISOString();
  user.passwordUpdatedAt = now;
  user.lastPasswordMethod = method;
  const list = Array.isArray(user.passwordHistory) ? user.passwordHistory : [];
  user.passwordHistory = [
    {
      id: `pw-${crypto.randomUUID().slice(0, 8)}`,
      method,
      timestamp: now,
      actorLabel,
    },
    ...list,
  ].slice(0, 10);
}

function addNotification(
  userId: string,
  title: string,
  body: string,
  type: NotificationItem['type'],
  relatedId?: string
): void {
  const db = loadDb();
  db.notifications.unshift({
    id: `notif-${crypto.randomUUID()}`,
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

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && APP_ORIGINS.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
    }
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'tasco' });
  });
  app.use('/api', dbSession);

  // Public bootstrap data for customer homepage & discovery
  app.get('/api/bootstrap', (req: AuthedRequest, res) => {
    const db = loadDb();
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

    res.json({
      categories: db.categories,
      homepageConfig: db.homepageConfig,
      announcements: activeAnnouncements,
      featuredProviders,
      topRatedProviders,
      totalProviders: activeProviders.length,
      publicReviews,
    });
  });

  // Advanced service & location-based provider search
  app.get('/api/providers', optionalAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const q = cleanString(req.query.q, 120).toLowerCase();
    const category = cleanString(req.query.category, 80);
    const subcategory = cleanString(req.query.subcategory, 80).toLowerCase();
    const district = cleanString(req.query.district, 60);
    const city = cleanString(req.query.city, 80).toLowerCase();
    const sort = cleanString(req.query.sort, 30) || 'recommended';
    const availableOnly = req.query.availableOnly === 'true';
    const verifiedOnly = req.query.verifiedOnly === 'true';
    const minRating = Number(req.query.minRating) || 0;
    const maxDistanceKm = Number(req.query.maxDistanceKm) || 0;
    const userLat = Number(req.query.lat);
    const userLng = Number(req.query.lng);
    const hasCoords = Number.isFinite(userLat) && Number.isFinite(userLng) && (userLat !== 0 || userLng !== 0);

    let blockedSet = new Set<string>();
    if (req.auth) {
      const me = db.users.find((u) => u.id === req.auth?.userId);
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

    res.json({ providers: results });
  });

  app.get('/api/providers/:id', (req, res) => {
    const db = loadDb();
    const provider = db.providers.find((p) => p.id === req.params.id && !p.suspended);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    const category = db.categories.find((c) => c.id === provider.primaryCategoryId);
    const reviews = db.reviews
      .filter((r) => r.providerId === provider.id && !r.flagged)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({
      provider: {
        ...provider,
        categoryName: category?.name || 'Service',
      },
      reviews,
    });
  });

  // Registration (Customer or Service Provider)
  app.post('/api/auth/register', (req, res) => {
    const db = loadDb();
    const name = cleanString(req.body?.name, 80);
    const rawEmail = cleanString(req.body?.email, 120).toLowerCase();
    const rawPhone = cleanString(req.body?.phone, 30);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const district = cleanString(req.body?.district, 60) || 'Colombo';
    const city = cleanString(req.body?.city, 80) || 'Colombo 05 (Havelock Town)';
    const requestedRole: UserRole = req.body?.role === 'provider' ? 'provider' : 'customer';

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name' });
      return;
    }
    if (!isValidMobileNumber(rawPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number' });
      return;
    }
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters' });
      return;
    }
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (db.users.some((u) => normalizePhoneNumber(u.phone) === normalizedPhone)) {
      res.status(409).json({ error: 'An account with this mobile number already exists' });
      return;
    }
    if (rawEmail && db.users.some((u) => u.email === rawEmail)) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const email = rawEmail;
    const formattedPhone = formatMobileNumber(rawPhone);
    const userId = `usr-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const newUser = {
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
          id: `addr-${crypto.randomUUID().slice(0, 8)}`,
          label: 'Home',
          district,
          city,
          addressNote: '',
          isDefault: true,
        },
      ],
      preferences: defaultCustomerPreferences(),
      passwordUpdatedAt: now,
      lastPasswordMethod: 'registration' as const,
      passwordHistory: [
        {
          id: `pw-${crypto.randomUUID().slice(0, 8)}`,
          method: 'registration' as const,
          timestamp: now,
          actorLabel: 'Account registered',
        },
      ],
      passwordHash: hashPassword(password),
      createdAt: now,
    };

    db.users.push(newUser);

    let providerProfile: ProviderProfile | null = null;
    if (requestedRole === 'provider') {
      const distInfo = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];
      const businessName = cleanString(req.body?.businessName, 100) || name;
      const primaryCategoryId = cleanString(req.body?.primaryCategoryId, 60) || db.categories[0]?.id || 'cat-home';
      const subcategories = Array.isArray(req.body?.subcategories)
        ? req.body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean).slice(0, 6)
        : ['Home Maintenance'];
      providerProfile = {
        id: `prov-${crypto.randomUUID()}`,
        userId,
        displayName: name,
        businessName,
        tagline: cleanString(req.body?.tagline, 140) || `Service professional in ${district}`,
        bio: cleanString(req.body?.bio, 1000) || `Experienced service provider offering ${subcategories.join(', ')} in ${city}, ${district}.`,
        profilePhoto: '',
        coverPhoto: '',
        primaryCategoryId,
        subcategories: subcategories.length > 0 ? subcategories : ['Home Maintenance'],
        skills: subcategories.slice(0, 4),
        experienceYears: Math.max(0, Math.min(50, Number(req.body?.experienceYears) || 2)),
        district,
        city,
        coverageDistricts: [district],
        lat: distInfo.lat,
        lng: distInfo.lng,
        startingPriceLkr: Math.max(500, Math.min(1000000, Number(req.body?.startingPriceLkr) || 2500)),
        priceUnit: 'per visit',
        availabilityStatus: 'available',
        workingHours: 'Mon–Sat · 8:00 AM – 6:00 PM',
        portfolio: [],
        isVerified: false, // Must be verified by Admin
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
      userId,
      'Welcome to tasco',
      requestedRole === 'provider'
        ? 'Your service provider profile is live. Complete your portfolio and request verification from your dashboard.'
        : 'Your tasco account is ready. Search verified professionals across Sri Lanka.',
      'system'
    );

    saveDb(db);
    const token = issueSessionToken(userId, requestedRole, email || normalizedPhone);
    res.status(201).json({
      token,
      user: toPublicUser(newUser),
      providerProfile,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const db = loadDb();
    const rawPhone = cleanString(req.body?.phone, 30);
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = normalizedPhone
      ? db.users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone)
      : undefined;
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid mobile number or password' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
      return;
    }
    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const token = issueSessionToken(user.id, user.role, user.email || normalizedPhone);
    res.json({
      token,
      user: toPublicUser(user),
      providerProfile,
    });
  });

  // Forgot Password via Mobile OTP (Step 1: Send 6-digit OTP)
  app.post('/api/auth/forgot-password/request-otp', async (req, res) => {
    const db = loadDb();
    const rawPhone = cleanString(req.body?.phone, 30);
    if (!isValidMobileNumber(rawPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number (e.g., 077 123 4567)' });
      return;
    }
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const user = db.users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone);
    if (!user) {
      res.status(404).json({ error: 'No account found with this mobile number' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
      return;
    }
    try {
      const result = await issueMobileOtp(rawPhone, 'password_reset');
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(429).json({
        error: err instanceof Error ? err.message : 'Unable to send OTP right now',
      });
    }
  });

  // Forgot Password via Mobile OTP (Step 2: Verify OTP & set new password)
  app.post('/api/auth/forgot-password/reset', (req, res) => {
    const db = loadDb();
    const rawPhone = cleanString(req.body?.phone, 30);
    const otp = cleanString(req.body?.otp, 12);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidMobileNumber(rawPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters' });
      return;
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const user = db.users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone);
    if (!user) {
      res.status(404).json({ error: 'No account found with this mobile number' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
      return;
    }

    try {
      verifyMobileOtp(rawPhone, otp, 'password_reset');
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid or expired OTP code',
      });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.phoneVerified = true;
    appendPasswordSecurityEvent(user, 'otp_reset', 'Mobile OTP password reset');
    addNotification(
      user.id,
      'Password updated',
      'Your tasco account password was reset using mobile OTP verification.',
      'system'
    );
    saveDb(db);

    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const token = issueSessionToken(user.id, user.role, user.email || normalizedPhone);
    res.json({
      ok: true,
      token,
      user: toPublicUser(user),
      providerProfile,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (req.auth?.role === 'admin') {
      res.json({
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
      });
      return;
    }

    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const providerProfile = db.providers.find((p) => p.userId === user.id) || null;
    const notifications = db.notifications.filter((n) => n.userId === user.id).slice(0, 40);
    res.json({
      user: toPublicUser(user),
      providerProfile,
      notifications,
    });
  });

  app.patch('/api/account/profile', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const name = cleanString(req.body?.name, 80);
    const rawPhone = cleanString(req.body?.phone, 30);
    const rawEmail = cleanString(req.body?.email, 120).toLowerCase();
    const district = cleanString(req.body?.district, 60);
    const city = cleanString(req.body?.city, 80);

    if (name && name.length >= 2) user.name = name;
    if (rawPhone) {
      if (!isValidMobileNumber(rawPhone)) {
        res.status(400).json({ error: 'Please enter a valid mobile number' });
        return;
      }
      const nextNorm = normalizePhoneNumber(rawPhone);
      if (db.users.some((u) => u.id !== user.id && normalizePhoneNumber(u.phone) === nextNorm)) {
        res.status(409).json({ error: 'This mobile number is already linked to another account' });
        return;
      }
      if (normalizePhoneNumber(user.phone) !== nextNorm) {
        user.phoneVerified = false;
      }
      user.phone = formatMobileNumber(rawPhone);
    }
    if (typeof req.body?.email === 'string') {
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
      }
      if (rawEmail && db.users.some((u) => u.id !== user.id && u.email === rawEmail)) {
        res.status(409).json({ error: 'This email is already linked to another account' });
        return;
      }
      user.email = rawEmail;
      user.emailVerified = Boolean(rawEmail);
    }
    if (district) user.district = district;
    if (city) user.city = city;
    if (isValidImageString(req.body?.avatarUrl)) {
      user.avatarUrl = req.body.avatarUrl;
    }
    if (Array.isArray(req.body?.savedAddresses)) {
      user.savedAddresses = sanitizeSavedAddresses(req.body.savedAddresses);
    }
    if (req.body?.preferences && typeof req.body.preferences === 'object') {
      user.preferences = sanitizeCustomerPreferences(req.body.preferences, user.preferences);
    }
    saveDb(db);
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/account/phone-otp/request', requireAuth, async (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const targetPhone = cleanString(req.body?.phone, 30) || user.phone;
    if (!isValidMobileNumber(targetPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number' });
      return;
    }
    const nextNorm = normalizePhoneNumber(targetPhone);
    if (db.users.some((u) => u.id !== user.id && normalizePhoneNumber(u.phone) === nextNorm)) {
      res.status(409).json({ error: 'This mobile number is already used by another account' });
      return;
    }
    try {
      const result = await issueMobileOtp(targetPhone, 'phone_verify');
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(429).json({
        error: err instanceof Error ? err.message : 'Unable to send OTP right now',
      });
    }
  });

  app.post('/api/account/phone-otp/verify', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const targetPhone = cleanString(req.body?.phone, 30) || user.phone;
    const otp = cleanString(req.body?.otp, 12);
    if (!isValidMobileNumber(targetPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number' });
      return;
    }
    const nextNorm = normalizePhoneNumber(targetPhone);
    if (db.users.some((u) => u.id !== user.id && normalizePhoneNumber(u.phone) === nextNorm)) {
      res.status(409).json({ error: 'This mobile number is already used by another account' });
      return;
    }
    try {
      verifyMobileOtp(targetPhone, otp, 'phone_verify');
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid or expired OTP code',
      });
      return;
    }
    user.phone = formatMobileNumber(targetPhone);
    user.phoneVerified = true;
    saveDb(db);
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/account/change-password', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    appendPasswordSecurityEvent(user, 'self_change', 'Updated in Account Settings');
    addNotification(
      user.id,
      'Password changed',
      'Your tasco account password was updated from Account Settings.',
      'system'
    );
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/account/favorites/:providerId', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const pid = req.params.providerId;
    if (!db.providers.some((p) => p.id === pid)) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    if (user.favorites.includes(pid)) {
      user.favorites = user.favorites.filter((id) => id !== pid);
    } else {
      user.favorites.push(pid);
    }
    saveDb(db);
    res.json({ favorites: user.favorites });
  });

  app.post('/api/account/block/:providerId', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const pid = req.params.providerId;
    if (user.blockedProviderIds.includes(pid)) {
      user.blockedProviderIds = user.blockedProviderIds.filter((id) => id !== pid);
    } else {
      user.blockedProviderIds.push(pid);
    }
    saveDb(db);
    res.json({ blockedProviderIds: user.blockedProviderIds });
  });

  app.post('/api/account/search-history', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const query = cleanString(req.body?.query, 100);
    if (query) {
      user.recentSearches = [query, ...user.recentSearches.filter((q) => q !== query)].slice(0, 8);
      saveDb(db);
    }
    res.json({ recentSearches: user.recentSearches });
  });

  app.delete('/api/account/search-history', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    user.recentSearches = [];
    saveDb(db);
    res.json({ recentSearches: [] });
  });

  // Become / Update Provider Profile
  app.post('/api/provider/profile', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    if (user.role === 'customer') {
      user.role = 'provider';
    }

    const district = cleanString(req.body?.district, 60) || user.district;
    const distInfo = SRI_LANKA_DISTRICTS.find((d) => d.name === district) || SRI_LANKA_DISTRICTS[0];
    const displayName = cleanString(req.body?.displayName, 80) || user.name;
    const businessName = cleanString(req.body?.businessName, 100) || displayName;
    const tagline = cleanString(req.body?.tagline, 140);
    const bio = cleanString(req.body?.bio, 1200);
    const primaryCategoryId = cleanString(req.body?.primaryCategoryId, 60) || db.categories[0]?.id || 'cat-home';
    const subcategories = Array.isArray(req.body?.subcategories)
      ? req.body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean).slice(0, 8)
      : ['Home Maintenance'];
    const skills = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s: unknown) => cleanString(s, 50)).filter(Boolean).slice(0, 10)
      : [];
    const coverageDistricts = Array.isArray(req.body?.coverageDistricts)
      ? req.body.coverageDistricts.map((s: unknown) => cleanString(s, 60)).filter(Boolean).slice(0, 25)
      : [district];
    const city = cleanString(req.body?.city, 80) || user.city;
    const experienceYears = Math.max(0, Math.min(60, Number(req.body?.experienceYears) || 1));
    const startingPriceLkr = Math.max(250, Math.min(5000000, Number(req.body?.startingPriceLkr) || 2500));
    const validUnits = ['per visit', 'per hour', 'per day', 'per project'] as const;
    const priceUnit = validUnits.includes(req.body?.priceUnit) ? req.body.priceUnit : 'per visit';
    const validAvailability = ['available', 'busy', 'by_appointment'] as const;
    const availabilityStatus = validAvailability.includes(req.body?.availabilityStatus)
      ? req.body.availabilityStatus
      : 'available';
    const workingHours = cleanString(req.body?.workingHours, 80) || 'Mon–Sat · 8:00 AM – 6:00 PM';
    const phone = cleanString(req.body?.phone, 30) || user.phone;

    let provider = db.providers.find((p) => p.userId === user.id);
    if (!provider) {
      provider = {
        id: `prov-${crypto.randomUUID()}`,
        userId: user.id,
        displayName,
        businessName,
        tagline: tagline || `Reliable professional in ${district}`,
        bio: bio || `Providing ${subcategories.join(', ')} services in ${city}.`,
        profilePhoto: isValidImageString(req.body?.profilePhoto) ? req.body.profilePhoto : '',
        coverPhoto: isValidImageString(req.body?.coverPhoto) ? req.body.coverPhoto : '',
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
      if (isValidImageString(req.body?.profilePhoto)) provider.profilePhoto = req.body.profilePhoto;
      if (isValidImageString(req.body?.coverPhoto)) provider.coverPhoto = req.body.coverPhoto;
    }

    if (Array.isArray(req.body?.portfolio)) {
      provider.portfolio = req.body.portfolio
        .slice(0, 8)
        .filter((item: any) => item && typeof item.title === 'string' && isValidImageString(item.imageUrl))
        .map((item: any) => ({
          id: cleanString(item.id, 60) || `pf-${crypto.randomUUID()}`,
          title: cleanString(item.title, 80),
          imageUrl: item.imageUrl,
          caption: cleanString(item.caption, 200),
        }));
    }

    saveDb(db);
    const token = issueSessionToken(user.id, user.role, user.email);
    res.json({ providerProfile: provider, user: toPublicUser(user), token });
  });

  // Service requests & bookings
  app.get('/api/requests', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const myProvider = db.providers.find((p) => p.userId === req.auth?.userId);
    const items = db.requests
      .filter(
        (r) =>
          r.customerId === req.auth?.userId ||
          (myProvider ? r.providerId === myProvider.id : false)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ requests: items });
  });

  app.post('/api/requests', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const customer = db.users.find((u) => u.id === req.auth?.userId);
    if (!customer) {
      res.status(404).json({ error: 'Customer account not found' });
      return;
    }
    const providerId = cleanString(req.body?.providerId, 80);
    const provider = db.providers.find((p) => p.id === providerId && !p.suspended);
    if (!provider) {
      res.status(404).json({ error: 'Selected provider was not found' });
      return;
    }
    if (provider.userId === customer.id) {
      res.status(400).json({ error: 'You cannot book your own provider profile' });
      return;
    }

    const title = cleanString(req.body?.title, 120);
    const description = cleanString(req.body?.description, 1500);
    const subcategory = cleanString(req.body?.subcategory, 80) || provider.subcategories[0] || 'General';
    const district = cleanString(req.body?.district, 60) || customer.district;
    const city = cleanString(req.body?.city, 80) || customer.city;
    const addressNote = cleanString(req.body?.addressNote, 240);
    const preferredDate = cleanString(req.body?.preferredDate, 30);
    const preferredTime = cleanString(req.body?.preferredTime, 40);
    const additionalRequirements = cleanString(req.body?.additionalRequirements, 500);
    const referencePhotos = sanitizeImageArray(req.body?.referencePhotos, 4);

    if (!title || title.length < 3) {
      res.status(400).json({ error: 'Please include a short title for your service request' });
      return;
    }
    if (!description || description.length < 10) {
      res.status(400).json({ error: 'Please describe the job details (at least 10 characters)' });
      return;
    }
    if (!preferredDate) {
      res.status(400).json({ error: 'Please select a preferred date' });
      return;
    }

    const cat = db.categories.find((c) => c.id === provider.primaryCategoryId);
    const now = new Date().toISOString();
    const newReq: ServiceRequest = {
      id: `req-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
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
      provider.userId,
      `New request: ${title}`,
      `${customer.name} in ${city}, ${district} requested ${subcategory} for ${preferredDate}.`,
      'request',
      newReq.id
    );

    saveDb(db);
    res.status(201).json({ request: newReq });
  });

  // Provider responds to service request
  app.patch('/api/requests/:id/respond', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const provider = db.providers.find((p) => p.userId === req.auth?.userId);
    if (!provider) {
      res.status(403).json({ error: 'Provider profile required' });
      return;
    }
    const item = db.requests.find((r) => r.id === req.params.id && r.providerId === provider.id);
    if (!item) {
      res.status(404).json({ error: 'Service request not found' });
      return;
    }
    if (item.status === 'completed' || item.status === 'cancelled') {
      res.status(400).json({ error: 'Closed requests cannot be modified' });
      return;
    }

    const action = cleanString(req.body?.action, 30);
    const note = cleanString(req.body?.note, 500);
    const now = new Date().toISOString();

    if (action === 'accept') {
      item.status = 'accepted';
      if (note) item.providerNote = note;
      addNotification(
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
        item.customerId,
        `Update on "${item.title}"`,
        `${provider.businessName} could not take this request.`,
        'request',
        item.id
      );
    } else if (action === 'quote') {
      const amountLkr = Number(req.body?.amountLkr);
      const breakdown = cleanString(req.body?.breakdown, 600);
      const estimatedDuration = cleanString(req.body?.estimatedDuration, 80) || '2–3 hours';
      const validUntil = cleanString(req.body?.validUntil, 30) || item.preferredDate;
      if (!Number.isFinite(amountLkr) || amountLkr < 100) {
        res.status(400).json({ error: 'Please enter a valid quotation amount in LKR' });
        return;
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
        item.customerId,
        `Quotation received: LKR ${Math.round(amountLkr).toLocaleString()}`,
        `${provider.businessName} sent a quotation for "${item.title}".`,
        'quote',
        item.id
      );
    } else if (action === 'propose_time') {
      const date = cleanString(req.body?.date, 30);
      const time = cleanString(req.body?.time, 40);
      if (!date || !time) {
        res.status(400).json({ error: 'Please provide both alternative date and time' });
        return;
      }
      item.status = 'alternative_proposed';
      item.proposedAlternative = { date, time, note };
      addNotification(
        item.customerId,
        `Alternative time suggested`,
        `${provider.businessName} proposed ${date} (${time}) for "${item.title}".`,
        'request',
        item.id
      );
    } else if (action === 'complete') {
      if (item.status !== 'confirmed' && item.status !== 'accepted') {
        res.status(400).json({ error: 'Only confirmed bookings can be marked completed' });
        return;
      }
      item.status = 'completed';
      provider.completedJobsCount += 1;
      addNotification(
        item.customerId,
        `Service completed: ${item.title}`,
        `${provider.businessName} marked this booking completed. You can now leave a verified rating and review.`,
        'review',
        item.id
      );
    } else {
      res.status(400).json({ error: 'Unsupported provider action' });
      return;
    }

    item.updatedAt = now;
    saveDb(db);
    res.json({ request: item });
  });

  // Customer actions on requests (confirm quote/booking, cancel, mark completed)
  app.patch('/api/requests/:id/customer-action', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const item = db.requests.find((r) => r.id === req.params.id && r.customerId === req.auth?.userId);
    if (!item) {
      res.status(404).json({ error: 'Service request not found' });
      return;
    }
    const provider = db.providers.find((p) => p.id === item.providerId);
    const action = cleanString(req.body?.action, 30);
    const now = new Date().toISOString();

    if (action === 'confirm') {
      if (!['quoted', 'accepted', 'alternative_proposed'].includes(item.status)) {
        res.status(400).json({ error: 'This request is not awaiting confirmation' });
        return;
      }
      if (item.status === 'alternative_proposed' && item.proposedAlternative) {
        item.preferredDate = item.proposedAlternative.date;
        item.preferredTime = item.proposedAlternative.time;
      }
      item.status = 'confirmed';
      if (provider) {
        addNotification(
          provider.userId,
          `Booking confirmed: ${item.title}`,
          `${item.customerName} confirmed the booking for ${item.preferredDate} (${item.preferredTime}).`,
          'booking',
          item.id
        );
      }
    } else if (action === 'complete') {
      if (item.status !== 'confirmed') {
        res.status(400).json({ error: 'Only confirmed bookings can be marked completed' });
        return;
      }
      item.status = 'completed';
      if (provider) {
        provider.completedJobsCount += 1;
        addNotification(
          provider.userId,
          `Job marked completed`,
          `${item.customerName} marked "${item.title}" as completed.`,
          'booking',
          item.id
        );
      }
    } else if (action === 'cancel') {
      if (item.status === 'completed') {
        res.status(400).json({ error: 'Completed bookings cannot be cancelled' });
        return;
      }
      item.status = 'cancelled';
      if (provider) {
        addNotification(
          provider.userId,
          `Request cancelled`,
          `${item.customerName} cancelled "${item.title}".`,
          'request',
          item.id
        );
      }
    } else {
      res.status(400).json({ error: 'Unsupported action' });
      return;
    }

    item.updatedAt = now;
    saveDb(db);
    res.json({ request: item });
  });

  // Messaging between customer and provider
  app.get('/api/messages', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const myProvider = db.providers.find((p) => p.userId === req.auth?.userId);
    const mine = db.messages
      .filter(
        (m) =>
          m.senderId === req.auth?.userId ||
          m.recipientId === req.auth?.userId ||
          m.customerId === req.auth?.userId ||
          (myProvider ? m.providerId === myProvider.id : false)
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    res.json({ messages: mine });
  });

  app.post('/api/messages', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sender = db.users.find((u) => u.id === req.auth?.userId);
    if (!sender) {
      res.status(404).json({ error: 'Sender account not found' });
      return;
    }
    const providerId = cleanString(req.body?.providerId, 80);
    const provider = db.providers.find((p) => p.id === providerId);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    const requestId = cleanString(req.body?.requestId, 80) || undefined;
    const text = cleanString(req.body?.text, 1200);
    const imageUrl = isValidImageString(req.body?.imageUrl) ? req.body.imageUrl : undefined;
    if (!text && !imageUrl) {
      res.status(400).json({ error: 'Message text or image is required' });
      return;
    }

    const isProviderSender = provider.userId === sender.id;
    let customerId = sender.id;
    let recipientId = provider.userId;

    if (isProviderSender) {
      const targetCustomerId = cleanString(req.body?.customerId, 80);
      if (!targetCustomerId) {
        res.status(400).json({ error: 'Customer ID required for provider reply' });
        return;
      }
      customerId = targetCustomerId;
      recipientId = targetCustomerId;
    }

    const conversationId = requestId ? `req:${requestId}` : `direct:${customerId}:${provider.id}`;
    const msg: BookingMessage = {
      id: `msg-${crypto.randomUUID()}`,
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
      recipientId,
      `New message from ${msg.senderName}`,
      text ? text.slice(0, 120) : 'Sent an image attachment.',
      'message',
      conversationId
    );
    saveDb(db);
    res.status(201).json({ message: msg });
  });

  // Verified booking reviews
  app.post('/api/reviews', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const customer = db.users.find((u) => u.id === req.auth?.userId);
    if (!customer) {
      res.status(404).json({ error: 'Customer account not found' });
      return;
    }
    const requestId = cleanString(req.body?.requestId, 80);
    const booking = db.requests.find(
      (r) => r.id === requestId && r.customerId === customer.id && r.status === 'completed'
    );
    if (!booking) {
      res.status(403).json({
        error: 'Only customers with a completed service booking can submit a verified review',
      });
      return;
    }
    if (db.reviews.some((r) => r.requestId === requestId && r.customerId === customer.id)) {
      res.status(409).json({ error: 'You have already reviewed this completed booking' });
      return;
    }
    const rating = Math.round(Number(req.body?.rating));
    const comment = cleanString(req.body?.comment, 1000);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5 stars' });
      return;
    }
    if (comment.length < 5) {
      res.status(400).json({ error: 'Please write a short review (at least 5 characters)' });
      return;
    }

    const review: ReviewItem = {
      id: `rev-${crypto.randomUUID()}`,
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
        provider.userId,
        `New ${rating}-star review`,
        `${customer.name} reviewed "${booking.title}".`,
        'review',
        review.id
      );
    }

    saveDb(db);
    res.status(201).json({ review });
  });

  app.patch('/api/notifications/read', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const id = cleanString(req.body?.id, 80);
    for (const n of db.notifications) {
      if (n.userId === req.auth?.userId && (!id || n.id === id)) {
        n.read = true;
      }
    }
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const reporter = db.users.find((u) => u.id === req.auth?.userId);
    if (!reporter) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const validTargets = ['provider', 'customer', 'review', 'platform'] as const;
    const targetType = validTargets.includes(req.body?.targetType) ? req.body.targetType : 'platform';
    const targetId = cleanString(req.body?.targetId, 80) || 'platform';
    const targetName = cleanString(req.body?.targetName, 120) || 'Platform Support';
    const reason = cleanString(req.body?.reason, 120);
    const details = cleanString(req.body?.details, 1000);
    if (!reason || !details) {
      res.status(400).json({ error: 'Please include both a reason and details' });
      return;
    }

    const report: SupportReport = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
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
    saveDb(db);
    res.status(201).json({ report });
  });

  // =========================================================================
  // ADMIN AUTH & DASHBOARD ENDPOINTS
  // =========================================================================

  app.get('/api/admin/status', (_req, res) => {
    const db = loadDb();
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const claimed = Boolean(db.adminCredentialHash);
    res.json({ envConfigured, claimed });
  });

  app.post('/api/admin/claim', (req, res) => {
    const db = loadDb();
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (envConfigured || db.adminCredentialHash) {
      res.status(409).json({ error: 'Admin access is already configured' });
      return;
    }
    const name = cleanString(req.body?.name, 80) || 'tasco Administrator';
    const email = cleanString(req.body?.email, 120).toLowerCase() || 'admin@tasco.lk';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 8 and 128 characters' });
      return;
    }
    db.adminName = name;
    db.adminEmail = email;
    db.adminCredentialHash = hashPassword(password);
    saveDb(db);
    const token = issueSessionToken('admin', 'admin', email);
    res.status(201).json({ token, email, name });
  });

  app.post('/api/admin/login', (req, res) => {
    const db = loadDb();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode && envPasscode.length > 0) {
      if (!verifyEnvPasscode(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid administrator passcode' });
        return;
      }
      const token = issueSessionToken('admin', 'admin', db.adminEmail || 'admin@tasco.lk');
      res.json({ token, email: db.adminEmail || 'admin@tasco.lk', name: db.adminName || 'tasco Administrator' });
      return;
    }

    if (!db.adminCredentialHash) {
      res.status(400).json({ error: 'Admin access has not been claimed yet' });
      return;
    }
    if (!verifyPassword(password, db.adminCredentialHash)) {
      res.status(401).json({ error: 'Invalid administrator password' });
      return;
    }
    const token = issueSessionToken('admin', 'admin', db.adminEmail || 'admin@tasco.lk');
    res.json({ token, email: db.adminEmail || 'admin@tasco.lk', name: db.adminName || 'tasco Administrator' });
  });

  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const db = loadDb();
    res.json({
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
    });
  });

  app.patch('/api/admin/providers/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    if (typeof req.body?.isVerified === 'boolean') {
      provider.isVerified = req.body.isVerified;
      addNotification(
        provider.userId,
        provider.isVerified ? 'Provider verification approved' : 'Verification status updated',
        provider.isVerified
          ? 'Your tasco provider profile now displays a Verified badge to customers.'
          : 'Your verification badge was updated by an administrator.',
        'system'
      );
    }
    if (typeof req.body?.idVerified === 'boolean') provider.idVerified = req.body.idVerified;
    if (typeof req.body?.isFeatured === 'boolean') provider.isFeatured = req.body.isFeatured;
    if (typeof req.body?.suspended === 'boolean') provider.suspended = req.body.suspended;
    saveDb(db);
    res.json({ provider });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (typeof req.body?.suspended === 'boolean') {
      user.suspended = req.body.suspended;
    }
    saveDb(db);
    res.json({ user: toPublicUser(user) });
  });

  app.get('/api/admin/users/:id/details', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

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

    res.json({
      user: toPublicUser(user),
      providerProfile,
      securityDetails: {
        algorithm: 'scrypt (one-way salted hash)',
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
    });
  });

  app.post('/api/admin/users/:id/reset-password', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const requestedPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const generateTemp = req.body?.generate === true;
    const assignedPassword = generateTemp
      ? `tasco-${crypto.randomInt(100000, 999999)}`
      : requestedPassword;

    if (assignedPassword.length < 6 || assignedPassword.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters' });
      return;
    }

    user.passwordHash = hashPassword(assignedPassword);
    appendPasswordSecurityEvent(user, 'admin_reset', 'Reset by Administrator');
    addNotification(
      user.id,
      'Password reset by administrator',
      'An administrator issued a new password for your tasco account. You can sign in and change it anytime in Account Settings.',
      'system'
    );
    saveDb(db);

    res.json({
      ok: true,
      assignedPassword,
      user: toPublicUser(user),
    });
  });

  app.post('/api/admin/categories', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const name = cleanString(req.body?.name, 80);
    const description = cleanString(req.body?.description, 240);
    const subcategories = Array.isArray(req.body?.subcategories)
      ? req.body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean)
      : [];
    if (!name) {
      res.status(400).json({ error: 'Category name is required' });
      return;
    }
    const category: CategoryItem = {
      id: `cat-${crypto.randomUUID().slice(0, 6)}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: description || `${name} professionals across Sri Lanka.`,
      featured: Boolean(req.body?.featured),
      subcategories,
    };
    db.categories.push(category);
    saveDb(db);
    res.status(201).json({ category });
  });

  app.patch('/api/admin/categories/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    const name = cleanString(req.body?.name, 80);
    const description = cleanString(req.body?.description, 240);
    if (name) cat.name = name;
    if (description) cat.description = description;
    if (typeof req.body?.featured === 'boolean') cat.featured = req.body.featured;
    if (Array.isArray(req.body?.subcategories)) {
      cat.subcategories = req.body.subcategories.map((s: unknown) => cleanString(s, 60)).filter(Boolean);
    }
    saveDb(db);
    res.json({ category: cat });
  });

  app.delete('/api/admin/categories/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    db.categories = db.categories.filter((c) => c.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/admin/reviews/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const rev = db.reviews.find((r) => r.id === req.params.id);
    if (!rev) {
      res.status(404).json({ error: 'Review not found' });
      return;
    }
    if (typeof req.body?.flagged === 'boolean') {
      rev.flagged = req.body.flagged;
      recalculateProviderRating(db, rev.providerId);
    }
    saveDb(db);
    res.json({ review: rev });
  });

  app.patch('/api/admin/reports/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const rep = db.reports.find((r) => r.id === req.params.id);
    if (!rep) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    if (req.body?.status === 'open' || req.body?.status === 'investigating' || req.body?.status === 'resolved') {
      rep.status = req.body.status;
    }
    saveDb(db);
    res.json({ report: rep });
  });

  app.post('/api/admin/announcements', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const title = cleanString(req.body?.title, 100);
    const message = cleanString(req.body?.message, 320);
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required' });
      return;
    }
    const ann: PlatformAnnouncement = {
      id: `ann-${crypto.randomUUID().slice(0, 6)}`,
      title,
      message,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(ann);
    saveDb(db);
    res.status(201).json({ announcement: ann });
  });

  app.patch('/api/admin/announcements/:id', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const ann = db.announcements.find((a) => a.id === req.params.id);
    if (!ann) {
      res.status(404).json({ error: 'Announcement not found' });
      return;
    }
    if (typeof req.body?.active === 'boolean') ann.active = req.body.active;
    saveDb(db);
    res.json({ announcement: ann });
  });

  app.patch('/api/admin/homepage', requireAuth, requireRole('admin'), (req, res) => {
    const db = loadDb();
    const heroHeadline = cleanString(req.body?.heroHeadline, 120);
    const heroSubheadline = cleanString(req.body?.heroSubheadline, 260);
    if (heroHeadline) db.homepageConfig.heroHeadline = heroHeadline;
    if (heroSubheadline) db.homepageConfig.heroSubheadline = heroSubheadline;
    if (Array.isArray(req.body?.frequentlyRequested)) {
      db.homepageConfig.frequentlyRequested = req.body.frequentlyRequested
        .map((s: unknown) => cleanString(s, 60))
        .filter(Boolean)
        .slice(0, 8);
    }
    saveDb(db);
    res.json({ homepageConfig: db.homepageConfig });
  });

  app.get('/api/download/tasco-android-kit.zip', requireAuth, requireRole('admin'), (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'exports', 'tasco-android-kit.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Build kit archive not generated yet' });
      return;
    }
    res.download(zipPath, 'tasco-android-kit.zip');
  });

  // Vite dev middleware or static dist serving
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = isProduction && fs.existsSync(distDir);

  const httpServer = http.createServer(app);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else if (!isEdge) {
    // Local development only; the variable keeps Vite out of the server bundle
    const viteName = 'vite';
    const { createServer: createViteServer } = await import(viteName);
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`tasco server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start tasco server:', err);
  process.exit(1);
});
