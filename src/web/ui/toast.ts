/**
 * One short message at a time, announced to screen readers. It springs up
 * from the bottom with an icon (a filling cup for a logged drink, a tick,
 * or "!"), shows how long it stays with a thin line, and slides away. Tap to
 * dismiss. A new message replaces the current one with a small bump.
 * With `action` (e.g. "Annuler") it shows a button and stays at least 5 s.
 */
import { CUP } from "./drink/glasses";
import { faceSvg } from "./faces";
import { t as say } from "./i18n";
import { leaveToast, type CarriedToast } from "../carry";

type Kind = "info" | "success" | "error" | "drink";
/** `undoDrink`: the logged drink this takes back, so the button still works if the next page shows the message. */
type Action = { label: string; run: () => void; undoDrink?: string };
/** `carried`: shown for exactly `ms`, the time it had left on the page before. */
/** `face`: the mood just saved, shown in the circle instead of the tick. */
/** `icon`: a drawing (HTML of ours) in the circle instead. */
/** `rate`: asks if it's a good one here, with a heart and a face under the message. */
type Opts = number | { rate?: (liked: boolean | null) => void; face?: number; icon?: string; ms?: number; label?: string; action?: Action; carried?: boolean };

let host: HTMLDivElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** What's on screen and until when: leaving the page hands it to the next one (ui/CarriedToast.tsx). */
let shown: (CarriedToast & { until: number }) | null = null;
if (typeof window !== "undefined") {
  addEventListener("pagehide", () => {
    const left = shown ? shown.until - Date.now() : 0;
    if (shown && host?.dataset.show === "true" && !leaving && left > 500) leaveToast({ ...shown, ms: left });
  });
}

const TICK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path class="toast-tick" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BANG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 6v8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="18.5" r="1.8" fill="currentColor"/></svg>';
const GLASS = `<svg class="toast-cup" viewBox="${CUP.box.join(" ")}" fill="currentColor" aria-hidden="true"><clipPath id="toast-cup"><path d="${CUP.inside}"/></clipPath><g clip-path="url(#toast-cup)"><rect class="toast-liquid" x="8" y="${CUP.full}" width="60" height="${CUP.empty - CUP.full + 1}"/></g>${CUP.shape.map((d) => `<path d="${d}"/>`).join("")}</svg>`;

let leaving: Animation | null = null;

/** What to say once the message on screen has gone. Its button (Undo) calls that off. */
let next: (() => void) | null = null;
export const afterToast = (run: () => void) => { next = run; };
function gone() {
  const run = next;
  next = null;
  if (run) setTimeout(run, 250);
}

function stopLeaving() {
  if (!host) return;
  leaving = null;
  for (const a of host.getAnimations({ subtree: true })) if (a.id === "toast-exit") a.cancel();
}

/**
 * Exit in three beats: a small lift (anticipation), the pill shrinks
 * sideways into its round icon while gliding to the centre, then the circle
 * pulls in and drops away (a back ease).
 */
function hide() {
  if (!host || host.dataset.show !== "true" || leaving) return;
  const el = host;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate || el.dataset.rate) { el.dataset.show = "false"; return gone(); }
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const shift = w / 2 - h / 2; // the icon's circle, moved to the middle
  const keep = Math.max(w - h, 0);
  const opts = (o: KeyframeAnimationOptions) => ({ id: "toast-exit", fill: "forwards" as const, ...o });
  leaving = el.animate(
    [
      { offset: 0, transformOrigin: "50% 50%", transform: "translate(-50%, 0) scale(1)", clipPath: "inset(0 0 0 0 round 999px)", easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
      { offset: 0.16, transformOrigin: "50% 50%", transform: "translate(-50%, -4px) scale(1.04)", clipPath: "inset(0 0 0 0 round 999px)", easing: "cubic-bezier(0.7, 0, 0.25, 1)" },
      { offset: 0.6, transformOrigin: `${h / 2}px 50%`, transform: `translate(calc(-50% + ${shift}px), -2px) scale(1)`, clipPath: `inset(0 ${keep}px 0 0 round 999px)`, opacity: 1, easing: "cubic-bezier(0.36, 0, 0.66, -0.56)" },
      { offset: 1, transformOrigin: `${h / 2}px 50%`, transform: `translate(calc(-50% + ${shift}px), 14px) scale(0.15)`, clipPath: `inset(0 ${keep}px 0 0 round 999px)`, opacity: 0 },
    ],
    opts({ duration: 620 }),
  );
  el.querySelector(".toast-body")?.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-10px)" }], opts({ duration: 220, delay: 90, easing: "ease-in" }));
  el.querySelector(".toast-timer")?.animate([{ opacity: 0.9 }, { opacity: 0 }], opts({ duration: 120 }));
  const me = leaving;
  me.onfinish = () => {
    if (leaving !== me) return;
    el.style.transition = "none";
    el.dataset.show = "false";
    stopLeaving();
    void el.offsetWidth;
    el.style.transition = "";
    gone();
  };
}

export function toast(message: string, kind: Kind = "info", opts: Opts = {}) {
  if (typeof document === "undefined") return;
  const o = typeof opts === "number" ? { ms: opts } : opts;
  const action = o.action;
  const ms = Math.max(o.ms ?? (kind === "error" ? 4000 : 2800), action && !o.carried ? 5000 : 0);
  const label = o.label;
  if (!host) {
    host = document.createElement("div");
    host.className = "toast";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    host.addEventListener("click", hide);
    document.body.appendChild(host);
  }
  const replacing = host.dataset.show === "true" && !leaving;
  stopLeaving();
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  host.innerHTML =
    `<span class="toast-icon">${o.icon ? o.icon : o.face ? faceSvg(o.face) : kind === "drink" ? GLASS : kind === "error" ? BANG : TICK}</span>` +
    `<span class="toast-body">${label ? `<span class="toast-label">${esc(label)}</span>` : ""}<span class="toast-msg">${esc(message)}</span></span>` +
    (action ? `<button type="button" class="toast-action">${esc(action.label)}</button>` : "") +
    `<span class="toast-timer" style="animation-duration:${ms}ms"></span>`;
  host.toggleAttribute("data-rate", !!o.rate);
  if (o.rate) {
    const { rate } = o, row = document.createElement("span");
    host.dataset.rate = "true";
    row.className = "toast-rate";
    row.innerHTML = `<span>${esc(say("How is it here?"))}</span>` + ([["true", "red", "heart", "Like"], ["false", "tint", "face-meh", "Not for me"]] as const)
      .map(([v, tone, icon, name]) => `<button type="button" data-v="${v}" data-tone="${tone}" aria-pressed="false" aria-label="${esc(say(name))}"><i class="fa-solid fa-${icon}" aria-hidden="true"></i></button>`).join("");
    host.append(row);
    const both = [...row.querySelectorAll("button")];
    for (const b of both) b.addEventListener("click", (e) => {
      e.stopPropagation();
      const on = b.getAttribute("aria-pressed") !== "true";
      for (const x of both) x.setAttribute("aria-pressed", String(on && x === b));
      rate(on ? b.dataset.v === "true" : null);
      clearTimeout(timer);
      timer = setTimeout(hide, 1600);
    });
  }
  if (action) {
    host.querySelector<HTMLButtonElement>(".toast-action")!.addEventListener("click", (e) => {
      e.stopPropagation();
      next = null;
      action.run();
      hide();
    });
  }
  // A button that only this page can answer isn't handed on.
  shown = action && !action.undoDrink ? null : { message, kind, label, ms, undoDrink: action?.undoDrink, until: Date.now() + ms };
  host.dataset.kind = kind;
  // Restart the entrance (or the bump, when a toast is already showing).
  host.dataset.show = "false";
  host.dataset.bump = replacing ? "true" : "false";
  void host.offsetWidth;
  host.dataset.show = "true";
  clearTimeout(timer);
  timer = setTimeout(hide, ms);
}
