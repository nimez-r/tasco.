import {
  handleOfflineApiRequest,
  syncBootstrapToOfflineCache,
  syncProvidersToOfflineCache,
} from './offlineApi.ts';

let memoryToken: string | null = null;

// Server address, set at build time (empty = same origin / offline app)
const API_BASE = (
  // @ts-ignore - replaced by Vite at build time
  import.meta.env.VITE_API_URL || ''
).replace(/\/$/, '');

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

function isBundledNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (win.Capacitor?.isNativePlatform?.() === true) return true;
  if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') {
    return true;
  }
  return false;
}

function shouldUseOfflineFallbackImmediately(): boolean {
  if (isBundledNativeRuntime()) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (memoryToken && memoryToken.startsWith('offline-tok:')) return true;
  return false;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  // With a server, only reading works offline. Changes need internet,
  // otherwise they would be saved on this phone only and never reach the server.
  const offline = () => {
    if (API_BASE && (options.method || 'GET').toUpperCase() !== 'GET') {
      throw new Error('Cannot reach the server. Check your internet and try again.');
    }
    return handleOfflineApiRequest<T>(path, options, memoryToken);
  };

  const useOfflineNow = API_BASE
    ? typeof navigator !== 'undefined' && navigator.onLine === false
    : shouldUseOfflineFallbackImmediately();
  if (useOfflineNow) return offline();

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    return offline();
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json') || res.status >= 502) {
    // Bundled static WebView / SW fallback returns HTML (or 404/502) when no API server exists
    return offline();
  }

  const data = await res.json();

  if (!res.ok) {
    const message = data && typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }

  if ((options.method || 'GET').toUpperCase() === 'GET' && data) {
    if (path === '/api/bootstrap') {
      syncBootstrapToOfflineCache(data);
    } else if (path === '/api/providers' && Array.isArray(data.providers)) {
      syncProvidersToOfflineCache(data.providers);
    }
  }

  return data as T;
}

export function formatLkr(amount: number): string {
  return `LKR ${Math.round(amount).toLocaleString('en-LK')}`;
}

export async function downloadAdminBuildKit(): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(`${API_BASE}/api/download/tasco-android-kit.zip`, { headers });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data && typeof data.error === 'string') {
        message = data.error;
      }
    } catch {
      // ignore non-json error response
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tasco-android-kit.zip';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Please select a PNG, JPG, or WebP image'));
      return;
    }
    if (file.size > 500 * 1024) {
      reject(new Error('Image must be smaller than 500 KB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}
