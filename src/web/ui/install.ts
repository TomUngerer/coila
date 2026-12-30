/** Coilà as an app on the phone: is it one already, and the browser's own offer to make it one. */
import { useSyncExternalStore } from "react";

/** Chrome's offer. It comes once, often before React does, so the page's head keeps it (layouts/AppPage.astro). */
type Offer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global { interface Window { __coilaInstall?: Offer | null } }

export const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

let done = false; // installed while this tab was open: the tab itself stays a tab
const changed = () => dispatchEvent(new Event("coila-install"));

/** "no": nothing to offer (it's the app already, or a computer whose browser can't). "ask": the browser asks. "how": by hand. */
export type InstallState = "no" | "ask" | "how";
const look = (): InstallState => {
  if (done || installed()) return "no";
  if (window.__coilaInstall) return "ask";
  return apple() || /Android/.test(navigator.userAgent) ? "how" : "no";
};
const subscribe = (cb: () => void) => {
  const over = () => { done = true; window.__coilaInstall = null; cb(); };
  addEventListener("coila-install", cb);
  addEventListener("appinstalled", over);
  return () => { removeEventListener("coila-install", cb); removeEventListener("appinstalled", over); };
};
export const useInstall = () => useSyncExternalStore(subscribe, look, () => "no" as InstallState);

/** Shows the browser's question. An offer works once; after a "no" there's only the way by hand until it makes another. */
export async function askInstall() {
  const offer = window.__coilaInstall;
  if (!offer) return;
  try {
    await offer.prompt();
    if ((await offer.userChoice).outcome === "accepted") done = true;
  } finally {
    window.__coilaInstall = null;
    changed();
  }
}
