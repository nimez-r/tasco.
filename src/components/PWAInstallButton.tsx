import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { downloadAdminBuildKit } from '../lib/api.ts';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark';
}

export function PWAInstallButton({ variant = 'dark' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (isInstalled) {
    return null;
  }

  async function handleDownloadKit() {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadAdminBuildKit();
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to download build kit');
    } finally {
      setDownloading(false);
    }
  }

  const buttonClass =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-lg transition-colors whitespace-nowrap shrink-0'
      : 'inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F7] border border-neutral-300 dark:border-white/[0.1] hover:border-[#0A0A0A] dark:hover:border-neutral-400 bg-white dark:bg-[#111114] rounded-lg transition-colors whitespace-nowrap shrink-0';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonClass}>
        <Download className="w-3.5 h-3.5" />
        <span>Install Android App</span>
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setShowGuide(true)} className={buttonClass}>
        <Smartphone className="w-3.5 h-3.5" />
        <span>{isIOS ? 'Install on iOS' : 'Install Guide & Kit'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile app installation guide"
        >
          <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl w-full max-w-md p-6 text-[#0A0A0A] dark:text-[#F5F5F7]">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display font-bold text-base">
                {isIOS ? 'Install tasco. on iPhone / iPad' : 'Install & Build tasco. Mobile App'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white rounded-lg"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-3 space-y-2 text-xs text-neutral-600 dark:text-zinc-300 leading-relaxed list-decimal list-inside">
                <li>Tap the Share icon in your Safari toolbar.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
                <li>Tap Add to launch tasco. full-screen from your home screen.</li>
              </ol>
            ) : (
              <div className="mt-3 space-y-3 text-xs text-neutral-600 dark:text-zinc-300 leading-relaxed">
                <p>
                  <strong className="text-[#0A0A0A] dark:text-[#F5F5F7]">Instant Android install:</strong> Open the published tasco. URL in Chrome on Android, open the browser menu, and tap <strong>Install app</strong> (or Add to Home screen).
                </p>
                <p>
                  <strong className="text-[#0A0A0A] dark:text-[#F5F5F7]">Download Android Build Kit (.zip):</strong> Includes the compiled app, light/dark icons, <code className="font-mono text-[#0A0A0A] dark:text-[#A3E600]">capacitor.config.ts</code>, and <code className="font-mono text-[#0A0A0A] dark:text-[#A3E600]">npm run icons:sync</code>.
                </p>
                {downloadError && (
                  <p className="text-red-600 dark:text-red-400 font-medium">{downloadError}</p>
                )}
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadKit}
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] disabled:opacity-60 rounded-xl transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloading ? 'Preparing download...' : 'Download tasco-android-kit.zip'}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-3 w-full py-2 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-white rounded-xl"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
