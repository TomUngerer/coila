/**
 * Drinks logged without a connection (a basement, a dead zone). They wait
 * here, in this browser, with the time they were logged, and are sent in
 * order as soon as the connection is back. Today shows how many are waiting.
 */
import { useSyncExternalStore } from "react";
import { newId } from "./newId";
import { api, m } from "@/lib/convex";

export type PendingDrink = { key: string; user_visit_id: string; drink_id: number; timestamp: string; to_go?: boolean; name?: string; userId?: string };

const KEY = "coila:pending-drinks";
const listeners = new Set<() => void>();
let cache: PendingDrink[] | null = null;

function read(): PendingDrink[] {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { cache = []; }
  return cache!;
}
function write(next: PendingDrink[]) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  listeners.forEach((l) => l());
}

export function enqueue(d: Omit<PendingDrink, "key">) {
  const key = newId();
  write([...read(), { ...d, key }]);
  return key;
}

/** Take one back before it's sent. False when it has already gone. */
export function dequeue(key: string) {
  if (!read().some((x) => x.key === key)) return false;
  write(read().filter((x) => x.key !== key));
  return true;
}
/** The same coffee, waiting since less than `ms` ago. */
export const waitsAlready = (drink: number, now: number, ms: number) => read().some((x) => x.drink_id === drink && now - +new Date(x.timestamp) < ms);

/** Signing out drops them (after asking, in Settings). */
export const clearPending = () => write([]);

let flushing = false;
/** Send waiting drinks, oldest first; stop at the first failure and try again later. */
export async function flush(userId: string, onSent?: () => void) {
  if (flushing || !read().length || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
  flushing = true;
  try {
    // Only ever sent as the person who logged them.
    for (const d of read().filter((x) => !x.userId || x.userId === userId)) {
      try {
        await m(api.visits.insertVisitDrink, { user_visit_id: d.user_visit_id as any, drink_id: d.drink_id, timestamp: d.timestamp, to_go: d.to_go });
      } catch (e: any) {
        // A real rejection (visit gone) drops the drink; a network failure keeps it for later.
        if (/network|fetch|websocket|connection|timed? ?out/i.test(String(e?.message ?? ""))) break;
      }
      write(read().filter((x) => x.key !== d.key));
      onSent?.();
    }
  } finally {
    flushing = false;
  }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export function usePendingDrinks() {
  return useSyncExternalStore(subscribe, read, () => [] as PendingDrink[]);
}

export const isOfflineError = (e: unknown) =>
  (typeof navigator !== "undefined" && navigator.onLine === false) ||
  /network|fetch|websocket|connection|timed? ?out/i.test(String((e as any)?.message ?? ""));
