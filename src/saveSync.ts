/**
 * Mirrors every `pianopath.*` localStorage key to a save file on this computer
 * (served by the Vite plugin in vite.config.ts at /api/save).
 *
 * On start, the newer of the two copies wins: the file restores progress after
 * browser data was cleared; local changes made while the file was unreachable get
 * pushed to it. Without the server (e.g. a static build) this quietly does nothing.
 */

const PREFIX = 'pianopath.';
const STAMP = 'pianopath-savedAt'; // outside PREFIX so it isn't saved inside itself
const URL = '/api/save';

interface SaveData {
  savedAt: number;
  items: Record<string, string>;
}

let available = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function localStamp(): number {
  try {
    return Number(localStorage.getItem(STAMP)) || 0;
  } catch {
    return 0;
  }
}

function snapshot(): SaveData {
  const items: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX)) items[k] = localStorage.getItem(k) ?? '';
  }
  return { savedAt: localStamp() || Date.now(), items };
}

function isSave(v: unknown): v is SaveData {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as SaveData).savedAt === 'number' &&
    typeof (v as SaveData).items === 'object' &&
    (v as SaveData).items !== null
  );
}

function push(): void {
  if (!available) return;
  try {
    void fetch(URL, { method: 'PUT', body: JSON.stringify(snapshot()), keepalive: true }).catch(() => {});
  } catch {
    /* ignore */
  }
}

/** The save server only exists when PianoPath runs on this computer (or the home network). */
function localHost(): boolean {
  if (typeof location === 'undefined') return false;
  const h = location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h)
  );
}

/** Call before the app renders. Restores from the save file if it is newer. */
export async function restoreFromFile(): Promise<void> {
  // On a website (GitHub Pages) there's no save server: don't even ask.
  if (!localHost()) return;
  try {
    const res = await fetch(URL, { cache: 'no-store' });
    // Only PianoPath's own save server (the dev or preview server on this computer) says it's there;
    // anywhere else (a website such as GitHub Pages) nothing is ever sent.
    if (res.headers.get('X-PianoPath-Save') !== '1') return;
    if (res.status === 404) {
      available = true;
      push(); // first run: save what this browser already has
      return;
    }
    if (!res.ok) return;
    available = true;
    const data: unknown = await res.json();
    if (!isSave(data)) return;
    if (data.savedAt > localStamp()) {
      for (const [k, v] of Object.entries(data.items)) {
        if (k.startsWith(PREFIX) && typeof v === 'string') localStorage.setItem(k, v);
      }
      localStorage.setItem(STAMP, String(data.savedAt));
    } else if (data.savedAt < localStamp()) {
      push();
    }
  } catch {
    /* no server or no storage: keep going with what the browser has */
  }
}

/** Note that something changed; it reaches the file a moment later. */
export function markChanged(): void {
  try {
    localStorage.setItem(STAMP, String(Date.now()));
  } catch {
    return;
  }
  clearTimeout(timer);
  timer = setTimeout(push, 800);
}

// Don't lose the last change when the tab or browser closes.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      push();
    }
  });
}
