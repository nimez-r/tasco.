import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from './useTheme.ts';

export type AppIconPreference = 'auto' | 'dark' | 'light';

const ICON_STORAGE_KEY = 'tasco_app_icon';

function getInitialIconPreference(): AppIconPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const saved = window.localStorage.getItem(ICON_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'auto') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

function resolveIconEdition(pref: AppIconPreference, theme: ThemeMode): 'dark' | 'light' {
  if (pref === 'dark' || pref === 'light') return pref;
  return theme;
}

function applyWebAppIcon(edition: 'dark' | 'light') {
  if (typeof document === 'undefined') return;
  const iconHref = edition === 'dark' ? '/icon-dark.png' : '/icon-light.png';

  const existingFav = document.getElementById('app-favicon');
  if (existingFav && existingFav.parentNode) {
    const nextFav = document.createElement('link');
    nextFav.id = 'app-favicon';
    nextFav.rel = 'icon';
    nextFav.type = 'image/png';
    nextFav.href = `${iconHref}?v=${edition}`;
    existingFav.parentNode.replaceChild(nextFav, existingFav);
  }

  const apple = document.getElementById('app-apple-icon');
  if (apple) {
    apple.setAttribute('href', iconHref);
  }
}

async function applyNativeAppIcon(mode: AppIconPreference): Promise<void> {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    Capacitor?: {
      Plugins?: {
        AppIcon?: {
          setIcon?: (options: { mode: AppIconPreference }) => Promise<unknown>;
        };
      };
    };
  };
  try {
    await win.Capacitor?.Plugins?.AppIcon?.setIcon?.({ mode });
  } catch {
    // Web / unsupported runtime fallback: browser favicon & apple-touch-icon already updated
  }
}

export function useAppIcon(theme: ThemeMode) {
  const [appIcon, setAppIconState] = useState<AppIconPreference>(getInitialIconPreference);

  const effectiveEdition = resolveIconEdition(appIcon, theme);

  useEffect(() => {
    applyWebAppIcon(effectiveEdition);
  }, [effectiveEdition]);

  useEffect(() => {
    void applyNativeAppIcon(appIcon);
  }, [appIcon]);

  const setAppIcon = useCallback((next: AppIconPreference) => {
    setAppIconState(next);
    try {
      window.localStorage.setItem(ICON_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    void applyNativeAppIcon(next);
  }, []);

  return { appIcon, effectiveEdition, setAppIcon };
}
