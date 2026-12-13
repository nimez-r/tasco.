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

// Supabase storage. The secret key is only ever read on the server.
export const isEdge = typeof (globalThis as { Deno?: unknown }).Deno !== 'undefined';
export const isProduction = isEdge || process.env.NODE_ENV === 'production';

function findSecretKey(): string | undefined {
  if (process.env.SUPABASE_SECRET_KEY) return process.env.SUPABASE_SECRET_KEY.trim();
  // Provided automatically inside Supabase Edge Functions
  try {
    const keys = JSON.parse(process.env.SUPABASE_SECRET_KEYS || '{}') as Record<string, string>;
    if (keys.default) return keys.default;
  } catch {
    // fall through to the legacy key
  }
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
}

const SUPABASE_URL = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
const SUPABASE_KEY = findSecretKey();
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);
const TABLE = () => `${SUPABASE_URL}/rest/v1/tasco_state`;

function supabaseHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_KEY as string,
    'Content-Type': 'application/json',
  };
  // Legacy service_role keys are JWTs and also need the Authorization header
  if (SUPABASE_KEY?.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  return headers;
}

let version: string | null = null; // updated_at of the copy held in memory
let dirty = false;

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { ...supabaseHeaders(), ...(init.headers as Record<string, string>) },
  });
  if (!res.ok) throw new Error(`Supabase request failed (${res.status}): ${await res.text()}`);
  return res;
}

// Reload only when another server instance has changed the data
async function refreshDb(): Promise<void> {
  const head = (await (await request(`${TABLE()}?id=eq.1&select=updated_at`)).json()) as {
    updated_at: string;
  }[];
  if (head.length === 0) {
    await request(`${TABLE()}?on_conflict=id`, {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ id: 1, data: createSeedDatabase() }),
    });
  } else if (cachedDb && head[0].updated_at === version) {
    return;
  }
  const rows = (await (await request(`${TABLE()}?id=eq.1&select=data,updated_at`)).json()) as {
    data: TascoDatabase;
    updated_at: string;
  }[];
  cachedDb = rows[0].data;
  version = rows[0].updated_at;
}

// Saves only if nobody else saved since we loaded
async function commitDb(): Promise<boolean> {
  const res = await request(`${TABLE()}?id=eq.1&updated_at=eq.${encodeURIComponent(version as string)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ data: cachedDb, updated_at: new Date().toISOString() }),
  });
  const rows = (await res.json()) as { updated_at: string }[];
  if (rows.length === 0) return false;
  version = rows[0].updated_at;
  return true;
}

let queue: Promise<void> = Promise.resolve();

// Express middleware: load fresh data, and save it before the response is sent
export function dbSession(_req: unknown, res: any, next: (err?: unknown) => void): void {
  if (!useSupabase) {
    next(isProduction ? new Error('Database is not configured') : undefined);
    return;
  }
  queue = queue.then(
    () =>
      new Promise<void>((done) => {
        const timer = setTimeout(done, 15000);
        const finish = () => {
          clearTimeout(timer);
          done();
        };
        refreshDb()
          .then(() => {
            dirty = false;
            const end = res.end.bind(res);
            res.end = (...args: unknown[]) => {
              res.end = end;
              void (async () => {
                let saved = true;
                if (dirty) {
                  saved = await commitDb().catch((err) => {
                    console.error(err);
                    return false;
                  });
                }
                if (saved) {
                  end(...args);
                } else {
                  cachedDb = null;
                  const body = JSON.stringify({ error: 'Could not save. Please try again.' });
                  res.statusCode = 409;
                  res.setHeader('Content-Type', 'application/json');
                  res.setHeader('Content-Length', Buffer.byteLength(body));
                  end(body);
                }
                finish();
              })();
              return res;
            };
            next();
          })
          .catch((err) => {
            console.error(err);
            res.statusCode = 503;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Database is unavailable. Please try again.' }));
            finish();
          });
      })
  );
}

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
  if (useSupabase) {
    dirty = true; // written by dbSession before the response goes out
    return;
  }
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
