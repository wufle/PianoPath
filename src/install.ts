/**
 * Installing PianoPath as an app, so it opens from its own desktop or home
 * screen icon. Chrome and Edge offer an install button (`beforeinstallprompt`);
 * Safari and Firefox need a few steps by hand, which `installWay` picks.
 */
import { useEffect, useState } from 'react';
import { fetchLazyScreens } from './lazyScreens';

export type InstallWay =
  | 'button' // Chrome / Edge: our button opens the browser's install box
  | 'ios' // iPhone / iPad: Share, then Add to Home Screen
  | 'mac-safari' // Safari on a Mac: File, then Add to Dock
  | 'chrome-menu' // Chrome / Edge without the event yet: the install icon in the address bar
  | 'other'; // Firefox and others: use Chrome or Edge

/** Which way of installing fits this browser. Pure, so it can be tested. */
export function installWay(userAgent: string, hasPrompt: boolean, touchMac = false): InstallWay {
  if (hasPrompt) return 'button';
  const ua = userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (touchMac && /Macintosh/.test(ua))) return 'ios';
  if (/Firefox|FxiOS/.test(ua)) return 'other';
  if (/Edg\/|Chrome\/|CriOS/.test(ua)) return 'chrome-menu';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua)) return 'mac-safari';
  return 'other';
}

/** True when running on the computer's own copy started from PianoPath.cmd. */
export function isLocalCopy(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export const WEBSITE = 'https://wufle.github.io/PianoPath/';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

function runningAsApp(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/** Call once at start-up: catches the browser's install offer and adds offline support. */
export function initInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the browser's bar
    deferred = e as InstallPromptEvent;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    justInstalled = true;
    changed();
  });
  // Offline support only for the built site; in development it would hide code changes.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => saveForOffline())
        .catch(() => {});
    });
  }
}

/**
 * The service worker saves what it sees being fetched, but on the first visit
 * the app itself was fetched before it was there. So fetch it once more
 * (usually straight from the browser's cache), with the screens that load later.
 */
async function saveForOffline(): Promise<void> {
  const sw = navigator.serviceWorker;
  if (!sw.controller) await new Promise((done) => sw.addEventListener('controllerchange', done, { once: true }));
  const files = [
    ...[...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => s.src),
    ...[...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')].map((l) => l.href),
  ].filter((url) => new URL(url).origin === location.origin);
  await Promise.allSettled(files.map((url) => fetch(url)));
  await fetchLazyScreens();
}

export function useInstall() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const touchMac = navigator.maxTouchPoints > 1;
  return {
    /** Already opened as the installed app. */
    isApp: runningAsApp(),
    /** Installed during this visit. */
    justInstalled,
    way: installWay(navigator.userAgent, deferred !== null, touchMac),
    localCopy: isLocalCopy(location.hostname),
    /** Opens the browser's install box (Chrome / Edge). Resolves true if installed. */
    install: async (): Promise<boolean> => {
      const e = deferred;
      if (!e) return false;
      await e.prompt();
      const { outcome } = await e.userChoice;
      deferred = null;
      if (outcome === 'accepted') justInstalled = true;
      changed();
      return outcome === 'accepted';
    },
  };
}
