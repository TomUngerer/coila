/**
 * What this phone keeps so the app opens at once, with or without signal (as in LMAB's offline.ts):
 * who was signed in, and the last data each screen loaded. Every react-query answer is saved as it
 * arrives and put back when a page opens; live data replaces it as soon as it loads.
 * Storage can be full or blocked (private mode): every access is wrapped, and the app works without it.
 */
import type { QueryClient } from "@tanstack/react-query";
import { dropAlerts } from "../ui/pushOn";
import { clearCarried, keepForms, markStale, staleCopies } from "../carry";

const SESSION_KEY = "coila-session";
const PREFIX = "coila-saved:";
const MAX_AGE = 30 * 86_400_000;

/** Never saved: form state, everyone's emails and usernames, who you looked up, and where buddies are right now. */
const SKIP = new Set(["selected", "draft", "all-emails", "all-usernames", "people-found", "friends_out", "last_person_by_place", "geolocalisation"]);

export type SavedSession = { userId: string; username: string | null };
type Copy = { k: readonly unknown[]; at: number; v: unknown };

const keysWith = (prefix: string) => {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(prefix)) keys.push(k);
  }
  return keys;
};

/** Who was signed in on this phone, if its session is still there. The server checks it again. */
export function savedSession(): SavedSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as SavedSession | null;
    return s?.userId && keysWith("__convexAuthJWT").length ? s : null;
  } catch {
    return null;
  }
}

export function rememberSession(s: SavedSession) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* blocked storage */ }
}

/** Forget the session and every copy (signing out, so the next person on this phone sees nothing). */
export function clearSaved() {
  clearCarried();
  dropAlerts();
  try {
    for (const k of [SESSION_KEY, "@recent_items", ...keysWith(PREFIX)]) localStorage.removeItem(k);
  } catch { /* blocked storage: nothing was saved */ }
}

function readCopies(): [string, Copy][] {
  const out: [string, Copy][] = [];
  for (const key of keysWith(PREFIX)) {
    try {
      const c = JSON.parse(localStorage.getItem(key) ?? "") as Copy;
      if (Array.isArray(c.k) && Date.now() - c.at < MAX_AGE) { out.push([key, c]); continue; }
    } catch { /* damaged: dropped below */ }
    localStorage.removeItem(key);
  }
  return out;
}

function write(hash: string, copy: Copy) {
  const put = () => localStorage.setItem(PREFIX + hash, JSON.stringify(copy));
  try {
    put();
  } catch {
    // Full: make room by dropping the older half, then try once more.
    try {
      const old = readCopies().sort((a, b) => a[1].at - b[1].at);
      old.slice(0, Math.ceil(old.length / 2)).forEach(([key]) => localStorage.removeItem(key));
      put();
    } catch { /* this copy just won't be there offline */ }
  }
}

/** Puts the saved copies in the cache, and saves every answer from now on. */
export function keepCopies(client: QueryClient) {
  if (typeof window === "undefined") return;
  if (savedSession()) {
    try {
      // A change on the page before made some copies wrong: they're only shown if there's no signal to replace them.
      const stale = staleCopies();
      const late: Copy[] = [];
      for (const [key, copy] of readCopies()) {
        const { k, at, v } = copy;
        if (navigator.onLine && stale.has(key.slice(PREFIX.length))) { late.push(copy); continue; }
        // A night out ends at its `expires`: last night's visit isn't tonight's.
        const over = k[0] === "user_visits" && k[2] === "current" && Date.parse((v as { expires?: string } | null)?.expires ?? "") < Date.now();
        client.setQueryData(k, over ? null : v, { updatedAt: at });
      }
      window.addEventListener("offline", () => {
        for (const { k, at, v } of late.splice(0)) if (client.getQueryData(k) === undefined) client.setQueryData(k, v, { updatedAt: at });
      });
    } catch { /* blocked storage */ }
  } else {
    clearSaved();
  }
  keepForms(client);
  // The browser's back button can bring a page back as it was left: not after signing out.
  const hadSession = !!savedSession();
  window.addEventListener("pageshow", (e) => { if (e.persisted && hadSession && !savedSession()) location.reload(); });
  client.getQueryCache().subscribe((e) => {
    if (e.type === "updated" && e.action.type === "invalidate" && !SKIP.has(String(e.query.queryKey[0]))) markStale(e.query.queryHash, true);
    // Answers from the server only, not setQueryData (forms, or the copies above).
    if (e.type !== "updated" || e.action.type !== "success" || e.action.manual) return;
    const { queryKey, queryHash, state } = e.query;
    if (SKIP.has(String(queryKey[0])) || state.data === undefined || !savedSession()) return;
    write(queryHash, { k: queryKey, at: state.dataUpdatedAt, v: state.data });
    markStale(queryHash, false);
  });
}
