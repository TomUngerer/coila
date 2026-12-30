/** Notifications on this phone, with the app closed: is it on, turning it on and off. The service worker shows them (public/sw.js). */
import { useCallback, useEffect, useState } from "react";
import { api, m, q } from "@/lib/convex";
import { apple, installed } from "./install";

/** "install": an iPhone or iPad that only allows it from the home screen. "blocked": refused in the browser's settings. */
export type AlertState = "none" | "install" | "blocked" | "off" | "on";
const WANTED = "coila-alerts";

const wanted = () => { try { return localStorage.getItem(WANTED) === "1"; } catch { return false; } };
const want = (on: boolean) => { try { on ? localStorage.setItem(WANTED, "1") : localStorage.removeItem(WANTED); } catch { /* blocked storage */ } };

const worker = async () => ("serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined);

async function look(): Promise<AlertState> {
  if (apple() && !installed()) return "install";
  const reg = await worker();
  if (!reg || !("PushManager" in window) || !("Notification" in window)) return "none";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await reg.pushManager.getSubscription()) ? "on" : "off";
}

async function register(reg: ServiceWorkerRegistration) {
  const key = await q(api.push.key, {});
  if (!key) throw new Error("Notifications aren't set up on this server.");
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as string }));
  const { p256dh, auth } = sub.toJSON().keys as { p256dh: string; auth: string };
  await m(api.push.register, { endpoint: sub.endpoint, p256dh, auth });
  want(true);
}

/** At each opening: browsers change a phone's address now and then, and the server must have the latest. */
export async function refreshAlerts() {
  try {
    const reg = await worker();
    if (reg && wanted() && Notification.permission === "granted") await register(reg);
  } catch { /* no signal: next time */ }
}

/** Just before signing out, while the server still knows who's asking. Two seconds at most: dropAlerts does the rest. */
export async function leaveAlerts() {
  if (!wanted()) return;
  const tell = async () => {
    const sub = await (await worker())?.pushManager.getSubscription();
    if (sub) await m(api.push.unregister, { endpoint: sub.endpoint });
  };
  await Promise.race([tell().catch(() => {}), new Promise((done) => setTimeout(done, 2000))]);
}

/** Signing out: this phone gets nothing more for that account, even with no signal to tell the server. */
export function dropAlerts() {
  if (!wanted()) return;
  want(false);
  worker().then((reg) => reg?.pushManager.getSubscription()).then((sub) => sub?.unsubscribe()).catch(() => {});
}

export function usePhoneAlerts() {
  const [state, setState] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => look().catch(() => "none" as const).then(setState), []);
  useEffect(() => { refresh(); }, [refresh]);
  /** Throws when it didn't work. A refusal isn't an error: `state` says "blocked". */
  const set = async (on: boolean) => {
    setBusy(true);
    try {
      // Asked first: iPhones only allow the question straight after a tap.
      if (on && (await Notification.requestPermission()) !== "granted") return;
      const reg = await worker();
      if (!reg) return;
      if (on) return await register(reg);
      const sub = await reg.pushManager.getSubscription();
      want(false);
      if (sub) { await sub.unsubscribe(); await m(api.push.unregister, { endpoint: sub.endpoint }); }
    } finally {
      await refresh();
      setBusy(false);
    }
  };
  return { state, busy, set };
}
