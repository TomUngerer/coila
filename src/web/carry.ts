/**
 * What one screen leaves for the next, kept in this tab's sessionStorage so a refresh doesn't lose it: what was picked
 * and typed along a flow, which saved copies a change has made out of date, where each screen was scrolled, and the
 * message on screen.
 * Storage can be blocked: every access is wrapped.
 */
import type { QueryClient } from "@tanstack/react-query";

const FORMS = "coila-forms";
const STALE = "coila-stale";
const SCROLL = "coila-scroll";
const TOAST = "coila-toast";
const ROWS = "coila-rows";

function read<T>(key: string, empty: T): T {
  try { return (JSON.parse(sessionStorage.getItem(key) ?? "null") as T | null) ?? empty; } catch { return empty; }
}
function write(key: string, value: unknown) {
  try { value === null ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* blocked or full */ }
}

/** Signing out: nothing personal stays in the tab. */
export function clearCarried() {
  for (const k of [FORMS, STALE, TOAST, ROWS]) write(k, null);
}

// ------------------------------------------------------- picks and drafts

const isForm = (key: readonly unknown[]) => key[0] === "selected" || key[0] === "draft";
/** The forms, check-in steps and pickers. Any other page is outside a flow: what an abandoned one left is dropped there. */
const FLOW = /^\/(search\/[\w-]+|check-in\/\w+|visits\/\w+|\w+\/new(-\w+)?|\w+\/[^/]+\/edit|places\/edit-[\w-]+)$/;

/** In the middle of a form, a check-in or a picker. */
export const inFlow = () => FLOW.test(location.pathname.replace(/\/+$/, ""));
let forgetForms = () => {};
/** A screen outside every flow is on show: drop what the last one left (the router calls it). */
export const leaveFlow = () => { if (!inFlow()) forgetForms(); };

/** Puts back what the flow picked before a refresh, and keeps what's picked from now on. Values must survive JSON. */
export function keepForms(client: QueryClient) {
  if (!inFlow()) write(FORMS, null);
  forgetForms = () => client.removeQueries({ predicate: ({ queryKey }) => isForm(queryKey) && queryKey[1] !== "language" });
  const forms = read<Record<string, { k: readonly unknown[]; v: unknown }>>(FORMS, {});
  for (const { k, v } of Object.values(forms)) client.setQueryData(k, v);
  // The language chosen on a signed-out page holds on the next one, and for the account being made (ui/auth.tsx).
  try {
    const lang = localStorage.getItem("coila-lang");
    if (lang) client.setQueryData(["selected", "language"], lang);
  } catch { /* blocked storage */ }
  client.getQueryCache().subscribe((e) => {
    if (!isForm(e.query.queryKey)) return;
    if (e.type === "removed") delete forms[e.query.queryHash];
    else if (e.query.state.data !== undefined && (e.type === "added" || e.type === "updated")) forms[e.query.queryHash] = { k: e.query.queryKey, v: e.query.state.data };
    else return;
    write(FORMS, forms);
  });
}

// ---------------------------------------------------- out-of-date copies

/** Saved copies a change on an earlier page made wrong (by query hash). */
export const staleCopies = () => new Set(read<string[]>(STALE, []));
export function markStale(hash: string, stale: boolean) {
  const all = staleCopies();
  if (all.has(hash) === stale) return;
  stale ? all.add(hash) : all.delete(hash);
  write(STALE, [...all]);
}

// ----------------------------------------------------------------- scroll

type Spot = { path: string; y: number };
let waiting = 0;
/** Remember where this screen is scrolled, by its place in the tab's history. */
export const saveSpot = (idx: number, path: string) => write(SCROLL, { ...read<Record<string, Spot>>(SCROLL, {}), [idx]: { path, y: Math.round(scrollY) } });
/** Going back returns to that spot, once the screen is tall enough again; touching the screen first cancels it. */
export function restoreSpot(idx: number) {
  const mine = ++waiting;
  const spot = read<Record<string, Spot>>(SCROLL, {})[idx];
  const y = spot?.path === location.pathname ? spot.y : 0;
  if (!y) return scrollTo(0, 0);
  const until = performance.now() + 3000;
  for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, () => { if (mine === waiting) waiting++; }, { once: true, passive: true });
  const step = () => {
    if (mine !== waiting) return;
    if (performance.now() > until || document.documentElement.scrollHeight - innerHeight >= y) return scrollTo(0, y);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
export const cancelRestore = () => void waiting++;

/** How far a long list had been drawn (ui/scrolling.ts), so there's enough of it to go back to that spot. */
export const rowsShown = (list: string) => read<Record<string, number>>(ROWS, {})[list] ?? 0;
export const saveRows = (list: string, n: number) => write(ROWS, { ...read<Record<string, number>>(ROWS, {}), [list]: n });

// ---------------------------------------------------------------- message

export type CarriedToast = { message: string; kind: "info" | "success" | "error" | "drink"; label?: string; ms: number; undoDrink?: string };
export const leaveToast = (toast: CarriedToast) => write(TOAST, toast);
export function takeToast(): CarriedToast | null {
  const toast = read<CarriedToast | null>(TOAST, null);
  if (toast) write(TOAST, null);
  return toast;
}
