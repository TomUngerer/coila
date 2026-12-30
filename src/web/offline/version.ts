import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { inFlow } from "../carry";

declare global { interface Window { coilaNew?: boolean } }

const HALF_HOUR = 30 * 60_000;

/** Whether what's now saved on the phone is another version than the page on screen: the page may already have been the new one. */
async function differs() {
  try {
    const newest = (await caches.keys()).filter((k) => k.startsWith("coila-")).pop();
    const page = newest && await (await caches.open(newest)).match("/404"); // any page: they all load the same app
    if (!page) return true;
    const html = await page.text();
    const mine = [...document.querySelectorAll("link[rel=stylesheet][href^='/_astro/'], astro-island[component-url]")].map((el) => el.getAttribute("href") ?? el.getAttribute("component-url")!);
    return mine.some((file) => !html.includes(file));
  } catch { return true; }
}

/** Something typed, or a sheet open. */
const busy = () => inFlow() || !!document.querySelector("dialog[open]")
  || [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=checkbox], [type=radio], [type=hidden], [type=file]), textarea")].some((el) => el.value.trim());

/**
 * True once a new version is on the phone, ready to be shown. Phones look for one each time the app comes back on screen.
 * If it's there by then, the page refreshes by itself, unless you were in the middle of something.
 */
export function useNewVersion() {
  const client = useQueryClient();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let there = false, gone = false, looked = Date.now(), wait: ReturnType<typeof setTimeout> | undefined;
    const arrived = () => differs().then((yes) => { if (yes && !gone) { there = true; setReady(true); } });
    const look = () => {
      if (document.visibilityState !== "visible" || Date.now() - looked < 60_000) return;
      looked = Date.now();
      navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {}); // no signal: next time
    };
    const back = () => {
      clearTimeout(wait);
      if (document.visibilityState !== "visible") return;
      if (!there) return look();
      // A moment later: a tap on a notification may be opening its screen, and marking it read.
      wait = setTimeout(() => { if (!busy() && !client.isMutating()) location.reload(); }, 400);
    };
    if (window.coilaNew) arrived();
    addEventListener("coila-new", arrived);
    document.addEventListener("visibilitychange", back);
    const timer = setInterval(look, HALF_HOUR);
    return () => { gone = true; clearTimeout(wait); clearInterval(timer); removeEventListener("coila-new", arrived); document.removeEventListener("visibilitychange", back); };
  }, [client]);
  return ready;
}
