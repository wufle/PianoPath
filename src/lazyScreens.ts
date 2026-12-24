/**
 * Screens that load when first opened, to keep the start quick. Once the app
 * is running they're fetched in the background too (see install.ts), so the
 * installed app has them without the internet.
 */
import { lazy } from 'react';

// Chord finder brings its own music theory library.
const chordFinder = () => import('./components/ChordFinder');
const trainDriver = () => import('./components/TrainDriver');
const ghostHouse = () => import('./components/GhostHouse');
const echoParrot = () => import('./components/parrot/EchoParrot').then((m) => ({ default: m.EchoParrot }));

export const ChordFinder = lazy(chordFinder);
export const TrainDriver = lazy(trainDriver);
export const GhostHouse = lazy(ghostHouse);
export const EchoParrot = lazy(echoParrot);

/** Fetching ahead of time: if that fails, nobody is waiting for it. */
let background = false;

export async function fetchLazyScreens(): Promise<void> {
  background = true;
  await Promise.allSettled([chordFinder, trainDriver, ghostHouse, echoParrot].map((load) => load()));
  background = false;
}

const RELOADED = 'pianopath-reloaded';
/** Don't reload twice in a row: if a reload didn't help, another won't. */
const RELOAD_GAP = 60_000;

/** Whether a screen that failed to load is worth a reload (a new version of the app replaced its files). */
export function shouldReload(online: boolean, lastReload: number, now: number): boolean {
  return online && now - lastReload > RELOAD_GAP;
}

/** After a new version goes live, an open page asks for files that are gone: load the new page instead. */
export function reloadWhenOutdated(): void {
  window.addEventListener('vite:preloadError', () => {
    if (background) return;
    try {
      if (!shouldReload(navigator.onLine, Number(sessionStorage.getItem(RELOADED) ?? 0), Date.now())) return;
      sessionStorage.setItem(RELOADED, String(Date.now()));
    } catch {
      return; // can't tell whether we've just reloaded, so don't risk a loop
    }
    location.reload();
  });
}
