import fs from 'node:fs';
import path from 'node:path';
import { createSeedMarketplaceData } from '../shared/seedData.ts';
import type {
  BookingMessage,
  CategoryItem,
  HomepageConfig,
  NotificationItem,
  PlatformAnnouncement,
  ProviderProfile,
  PublicUser,
  ReviewItem,
  ServiceRequest,
  SupportReport,
} from '../shared/types.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface TascoDatabase {
  adminCredentialHash: string | null;
  adminEmail: string | null;
  adminName: string | null;
  homepageConfig: HomepageConfig;
  categories: CategoryItem[];
  users: StoredUser[];
  providers: ProviderProfile[];
  requests: ServiceRequest[];
  messages: BookingMessage[];
  reviews: ReviewItem[];
  notifications: NotificationItem[];
  reports: SupportReport[];
  announcements: PlatformAnnouncement[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'tasco-db.json');

function createSeedDatabase(): TascoDatabase {
  const seed = createSeedMarketplaceData();
  return {
    adminCredentialHash: null,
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

let cachedDb: TascoDatabase | null = null;

export function loadDb(): TascoDatabase {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    cachedDb = seed;
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    cachedDb = JSON.parse(raw) as TascoDatabase;
    return cachedDb;
  } catch {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    cachedDb = seed;
    return cachedDb;
  }
}

export function saveDb(db: TascoDatabase): void {
  cachedDb = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function recalculateProviderRating(db: TascoDatabase, providerId: string): void {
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
