/** Install / platform helpers shared by the install popup and (later) notifications. */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Call once, as early as possible: Chrome fires this event soon after the page loads. */
export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own popup instead of Chrome's mini bar
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    localStorage.setItem('app-installed', '1');
    notify();
  });
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('SW registration failed', err));
    });
  }
}

export const getInstallPrompt = () => deferredPrompt;
export function onInstallChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Ask the browser to show its install box (Android / desktop Chrome, Edge, Samsung). */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const p = deferredPrompt;
  deferredPrompt = null;
  await p.prompt();
  const { outcome } = await p.userChoice;
  notify();
  return outcome === 'accepted';
}

const ua = () => navigator.userAgent || '';

/** True when opened from the home-screen icon (installed app). */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(ua()) || (ua().includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export const isAndroid = () => /Android/i.test(ua());

/** Browsers inside other apps (Instagram, Facebook, etc.) cannot install apps. */
export function inAppBrowserName(): string | null {
  const u = ua();
  const apps: Array<[RegExp, string]> = [
    [/Instagram/i, 'Instagram'],
    [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
    [/WhatsApp/i, 'WhatsApp'],
    [/Line\//i, 'LINE'],
    [/Snapchat/i, 'Snapchat'],
    [/LinkedInApp/i, 'LinkedIn'],
    [/Twitter|TwitterAndroid/i, 'X (Twitter)'],
    [/Telegram/i, 'Telegram'],
    [/GSA\//i, 'the Google app'],
  ];
  for (const [re, name] of apps) if (re.test(u)) return name;
  if (isAndroid() && /; wv\)/.test(u)) return 'this app';
  return null;
}

/** On iPhone only Safari is reliable for adding to the home screen and notifications. */
export function isIOSNonSafari(): boolean {
  return isIOS() && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua());
}

/** Link that asks Android to open the current page in Chrome. */
export function chromeIntentUrl(): string {
  const { host, pathname, search } = window.location;
  return `intent://${host}${pathname}${search}#Intent;scheme=https;package=com.android.chrome;end`;
}
