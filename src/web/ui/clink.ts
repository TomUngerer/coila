import type { MouseEvent, PointerEvent } from "react";
import { haptic, knocks } from "./haptics";
import { reducedMotion } from "./motionPrefs";

/** Said to the coffee behind Today (CoffeeBackdrop), so it rocks too. */
export const CLINK = "coila-clink";
/** Tipped this far at most, in degrees; further along, the finger moves it less and less. */
const TIP = 26;
/** A finger that moved less than this was tapping. */
const SLOP = 6;
/** How hard it lands, swing after swing, in ms of buzz. */
const LANDS = [28, 18, 12, 9, 5];
let wobble: (Animation | undefined)[] = [];
/** `among`: only the glasses in there; the others go on rocking. */
const stop = (among?: HTMLElement[]) => {
  wobble = wobble.filter((a) => {
    const el = (a?.effect as KeyframeEffect | null | undefined)?.target;
    if (among && el && !among.some((g) => g.contains(el))) return true;
    a?.cancel();
    return false;
  });
};
let hold: { id: number; x: number; lean: number; tipping: boolean } | null = null;

/** The one that stands there, not the one being sent off (sendOff). */
const HERE = ".glass-in:not(.glass-gone)";

/** The glass without its shadow, which stays on the ground. */
const rock = (glass: HTMLElement) => glass.querySelector<HTMLElement>(`${HERE} .glass-rock`);

/** What's in it, unless it's empty. */
const coffee = (glass: HTMLElement) => glass.querySelector<HTMLElement>(`${HERE} [data-level]`);

/** It stands on the corner it leans over: the right one when it leans right. `data-foot`: how far they are from its middle, in % of its box (Cup.tsx). */
const corner = (glass: HTMLElement, lean: number) => `${50 + Math.sign(lean) * Number(rock(glass)?.dataset.foot ?? 22)}% 100%`;

/** How far steam trails, in degrees for each px/s its cup moves, and at most. How long it takes to follow, in s. */
const TRAIL = 0.13, TRAIL_MOST = 28, TRAIL_LAG = 0.09;
const trailing = new WeakSet<HTMLElement>();

/** The steam stays on the rim while its cup moves: it stands up straight whatever the cup does, but trails behind, then catches up. Stops by itself, once all is still. */
function trail(glasses: HTMLElement[]) {
  for (const glass of glasses) {
    if (trailing.has(glass) || !glass.querySelector(`${HERE} .steam-on`)) continue;
    trailing.add(glass);
    let last = 0, was: number | null = null, lean = 0, still = 0;
    const frame = (now: number) => {
      const it = glass.querySelector<HTMLElement>(HERE), cup = rock(glass), steam = it?.querySelector<HTMLElement>(".steam-on");
      if (!it || !cup || !steam || !glass.isConnected) return void trailing.delete(glass);
      const { rotate, transformOrigin } = getComputedStyle(cup), tip = parseFloat(rotate) || 0;
      // Where the rim is, sideways: how far the cup slid, and how far it leans from its height.
      const rim = (parseFloat(getComputedStyle(it).translate) || 0) + Math.sin((tip * Math.PI) / 180) * cup.offsetHeight * 0.6;
      const dt = Math.min(0.05, (now - last) / 1000);
      if (was !== null && dt > 0) {
        const to = -TRAIL_MOST * Math.tanh((((rim - was) / dt) * TRAIL) / TRAIL_MOST);
        lean += (to - lean) * (1 - Math.exp(-dt / TRAIL_LAG));
        still = Math.abs(rim - was) < 0.01 && Math.abs(lean) < 0.2 ? still + 1 : 0;
      }
      was = rim;
      last = now;
      if (still > 10 && !tip) {
        for (const p of ["rotate", "transform-origin", "--trail"]) steam.style.removeProperty(p);
        return void trailing.delete(glass);
      }
      steam.style.transformOrigin = transformOrigin;
      steam.style.rotate = `${tip}deg`;
      steam.style.setProperty("--trail", `${lean - tip}deg`);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}

/** Rocks from corner to corner until it stands still. `leans`: the furthest point of each swing, in degrees. */
function settle(glasses: HTMLElement | HTMLElement[], leans: number[], duration: number, tipped = false) {
  dispatchEvent(new Event(CLINK));
  if (reducedMotion()) return haptic();
  const all = [glasses].flat(), beats: { at: number; ms: number }[] = [], times = leans.map((d) => 0.12 + Math.abs(d) / Math.abs(leans[0]));
  stop(all);
  // Flat on the ground between two swings: that's where it changes corners, unseen. Smaller swings are quicker.
  // Each landing is felt, closer and closer together, as a glass sounds on a table.
  const whole = times.reduce((a, b) => a + b, 0) - (tipped ? times[0] / 2 : 0);
  wobble.push(...all.flatMap((glass, n) => {
    const frames: Keyframe[] = [];
    let at = 0;
    leans.forEach((d, i) => {
      const o = { transformOrigin: corner(glass, d) }, half = times[i] / 2 / whole;
      if (i || !tipped) { frames.push({ ...o, rotate: "0deg", offset: at, easing: "ease-out" }); at += half; }
      frames.push({ ...o, rotate: `${d}deg`, offset: at, easing: "ease-in" });
      at = Math.min(1, at + half);
      frames.push({ ...o, rotate: "0deg", offset: i === leans.length - 1 ? 1 : at });
      if (!n) beats.push({ at: at * duration, ms: LANDS[i] ?? 5 });
    });
    // The coffee turns the other way by as much: level.
    const level = frames.map(({ rotate, offset, easing }) => ({ rotate: `${-parseFloat(String(rotate))}deg`, offset, ...(easing ? { easing } : {}) }));
    // Its lid goes with it, while it's still on.
    const lid = lidded.has(glass) ? glass.querySelector<HTMLElement>(`${HERE} .glass-floor`) : null;
    return [rock(glass)?.animate(frames, { duration }), lid?.animate(frames, { duration }), coffee(glass)?.animate(level as Keyframe[], { duration })];
  }));
  knocks(beats);
  trail(all);
}

/** The cups to go whose lid is still on, though they're full. */
const lidded = new WeakSet<HTMLElement>();
/** A fresh cup to go arrives with its lid on; `wait` ms later, once it stands still, the lid hops off beside it and the steam comes out. */
export function lidOn(glass: HTMLElement, wait: number) {
  if (reducedMotion()) return;
  lidded.add(glass);
  // Two frames on, a first coffee has been poured: its cup is drawn full.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const it = glass.querySelector<HTMLElement>(`${HERE}[data-full]`), lid = it?.querySelector<SVGElement>(".cup-lid");
    if (!it || !lid) return void lidded.delete(glass);
    // The same hop as lid-off (app.css).
    lid.animate([
      { translate: "0 0", rotate: "0deg", easing: "ease-out" },
      { translate: "0 -6px", rotate: "-2deg", offset: 0.1, easing: "cubic-bezier(0.3, 0, 0.4, 1)" },
      { translate: "62px -30px", rotate: "38deg", offset: 0.48, easing: "cubic-bezier(0.5, 0, 0.8, 0.7)" },
      { translate: "34.5px 115.7px", rotate: "180deg", offset: 0.88, easing: "ease-out" },
      { translate: "34.5px 110px", rotate: "183deg", offset: 0.94, easing: "ease-in" },
      { translate: "34.5px 115.7px", rotate: "180deg" },
    ], { duration: 850, delay: wait, fill: "backwards" });
    // In the middle by itself, then it makes room for its lid.
    for (const el of it.querySelectorAll<HTMLElement>(":scope > :is(.glass-shadow, .glass-cast)")) el.animate([{ translate: "0" }, { translate: "-9px" }], { duration: 600, delay: wait + 150, easing: "cubic-bezier(0.3, 0, 0.2, 1)", fill: "backwards" });
    it.querySelector(".steam-on")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: wait + 450, fill: "backwards" });
    setTimeout(() => lidded.delete(glass), wait);
  }));
}
/** From when a cup starts to slide in to when it stands still, in ms. */
export const STILL = 1000;

/** Slid along the bar, it goes this far, in px. */
const SLIDE = 150;
let landing = 0, gone: HTMLElement[] = [];

/** How much is left to see of a glass `dx` px off its place: none by the edge of its light. */
export const there = (dx: number) => Math.min(1, Math.max(0, (63 - Math.abs(dx)) / 51));

/** The glass there now is sent off along the bar, as a copy: the next one takes its place. `to`: 1 to the right, -1 to the left. Several go together. `near`: it fades by the edge of its light. */
export function sendOff(glasses: HTMLElement | HTMLElement[], to: 1 | -1, near = false) {
  clearTimeout(landing);
  stop();
  for (const old of gone) old.remove();
  gone = [];
  if (reducedMotion()) return;
  for (const glass of [glasses].flat()) {
    const it = glass.querySelector<HTMLElement>(HERE);
    if (!it) continue;
    // Where a finger has taken it, and how faded it is there (profile.tsx).
    const now = getComputedStyle(it), from = parseFloat(now.translate) || 0, seen = Number(now.opacity), moved = seen < 1;
    const copy = it.cloneNode(true) as HTMLElement;
    gone.push(copy);
    copy.classList.add("glass-gone");
    glass.append(copy);
    copy.animate([{ translate: `${from}px`, opacity: seen }, { opacity: seen, offset: moved ? 0 : near ? 0.08 : 0.35 }, { opacity: 0, offset: moved ? 0.3 : near ? 0.42 : 1 }, { translate: `${to * SLIDE}px`, opacity: 0 }], { duration: 260, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)", fill: "forwards" }).onfinish = () => copy.remove();
  }
}

/** The next one slides in as from a barman's hand: fast, slower and slower, then it stops and tips a little the way it was going. `delay`: once the one before is out of the way, in ms. */
export function slideIn(glasses: HTMLElement | HTMLElement[], to: 1 | -1, near = false, delay = 0) {
  if (reducedMotion()) return;
  const duration = 440, all = [glasses].flat();
  for (const glass of all) {
    const it = glass.querySelector<HTMLElement>(HERE);
    it?.getAnimations().forEach((a) => a.id === "slide" && a.cancel());
    it?.animate([
      { translate: `${-to * SLIDE}px`, opacity: 0, easing: "cubic-bezier(0.25, 0.6, 0.5, 1)" },
      { opacity: 0, offset: near ? 0.2 : 0 },
      { opacity: 1, offset: near ? 0.5 : 0.3 },
      { translate: `${to * 5}px`, opacity: 1, offset: 0.86, easing: "ease-out" },
      { translate: "0", opacity: 1 },
    ], { duration, delay, fill: "backwards", id: "slide" });
  }
  trail(all);
  // Its slide is felt, lighter and lighter; then it lands.
  knocks([0, 45, 95, 155, 230].map((at, i) => ({ at: at + delay, ms: 5 - Math.min(i, 3) })));
  landing = window.setTimeout(() => { if (all[0]?.isConnected) settle(all, [7, -4, 2, -0.8].map((d) => d * to), 600); }, delay + duration * 0.8);
}

/** How long a cup takes to be drunk up, then stands there empty, in ms. */
const DRUNK = 650, EMPTY = 160;
/** What's in a full cup goes down, its steam first. Answers how long that takes, 0 when there's nothing to drink, and how to fill it again at once. */
function drinkUp(glass: HTMLElement): { ms: number; refill: () => void } {
  const it = glass.querySelector<HTMLElement>(`${HERE}[data-full]`);
  if (!it || reducedMotion()) return { ms: 0, refill: () => {} };
  const inside = it.querySelector<SVGElement>("[data-dry]"), steam = it.querySelector<HTMLElement>(".steam-on"), full = inside?.style.translate ?? "";
  if (steam) { steam.style.transition = "opacity 0.3s ease-out"; steam.style.opacity = "0"; }
  if (inside) { inside.style.transition = `translate ${DRUNK}ms cubic-bezier(0.45, 0, 0.4, 1)`; inside.style.translate = inside.dataset.dry!; }
  return {
    // In a paper cup, only the steam says so.
    ms: (inside ? DRUNK : 300) + EMPTY,
    refill() {
      if (inside) {
        inside.style.transition = "none";
        inside.style.translate = full;
        inside.getBoundingClientRect(); // there already, not on its way
        inside.style.removeProperty("transition");
      }
      if (steam) { steam.style.transition = "opacity 0.5s ease-in"; steam.style.removeProperty("opacity"); }
    },
  };
}

let changing = false;
/** Another one, without leaving Today: drunk up, the cup goes off to the left and a full one comes from the right. */
export function nextCup() {
  const glass = [...document.querySelectorAll<HTMLElement>(".today-glass .glass--disc")].find((e) => e.offsetWidth);
  if (!glass || changing) return;
  const { ms, refill } = drinkUp(glass);
  if (!ms) return; // empty: it fills up by itself
  changing = true;
  setTimeout(() => {
    const moves = slideAway(glass, -1, FINISHED);
    setTimeout(() => {
      changing = false;
      moves.forEach((m) => m.cancel());
      refill();
      if (!glass.isConnected) return;
      slideIn(glass, -1, false, 90);
      lidOn(glass, 90 + STILL);
    }, FINISHED);
  }, ms);
}

/** How long it takes to leave for a check-in's steps, in ms: it draws back and tips a little first, then goes, flat on the bar again. Its circle stays. */
export const AWAY = 400;
/** Once it's been drunk up, it takes its time: a longer run-up, leaning further back. */
const FINISHED = 820;
export function slideAway(glass: HTMLElement, to: 1 | -1, duration = AWAY): Animation[] {
  clearTimeout(landing);
  stop();
  const it = glass.querySelector<HTMLElement>(HERE), going = "cubic-bezier(0.5, 0, 0.9, 0.6)";
  const long = duration > AWAY, ready = long ? 0.66 : 0.42, after = (part: number) => ready + (1 - ready) * part;
  const moves = [
    it?.animate([
      { translate: "0", opacity: 1, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
      { translate: `${-to * (long ? 22 : 14)}px`, opacity: 1, offset: ready, easing: going },
      { opacity: 1, offset: after(0.4) },
      { translate: `${to * SLIDE}px`, opacity: 0 },
    ], { duration, fill: "forwards" }),
    rock(glass)?.animate([
      { transformOrigin: corner(glass, -to), rotate: "0deg", easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
      { transformOrigin: corner(glass, -to), rotate: `${-to * (long ? 13 : 7)}deg`, offset: ready, easing: "ease-in" },
      { transformOrigin: corner(glass, -to), rotate: "0deg", offset: after(0.5) },
      { transformOrigin: corner(glass, -to), rotate: "0deg" },
    ], { duration, fill: "forwards" }),
  ];
  trail([glass]);
  return moves.filter((m) => !!m);
}

/** A tap makes it wobble, away from the finger. */
function nudge(e: MouseEvent<HTMLElement>) {
  const box = e.currentTarget.getBoundingClientRect(), to = e.clientX < box.left + box.width / 2 ? 1 : -1;
  settle(e.currentTarget, [9, -5.5, 3, -1.2, 0.4].map((d) => d * to), 745);
}

/** A total's cup (Cup.tsx), just for fun too. A swipe across them is for changing the period, not a tap. */
let pressed = 0;
export const tappable = {
  onPointerDown(e: PointerEvent<HTMLElement>) { pressed = e.clientX; },
  onClick(e: MouseEvent<HTMLElement>) { if (Math.abs(e.clientX - pressed) < SLOP) nudge(e); },
};

/** The glass on Today, just for fun: a tap makes it wobble, a swipe tips it with the finger. Nothing is logged. `onTap` may take the tap for itself. */
export function rocking(onTap: () => boolean) {
  const end = (e: PointerEvent<HTMLElement>) => {
    if (!hold || hold.id !== e.pointerId || !hold.tipping) return;
    const { lean } = hold, el = rock(e.currentTarget);
    el?.style.removeProperty("rotate");
    coffee(e.currentTarget)?.style.removeProperty("rotate");
    settle(e.currentTarget, [1, -0.55, 0.3, -0.14, 0.05].map((k) => k * lean), 925, true);
  };
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) { hold = { id: e.pointerId, x: e.clientX, lean: 0, tipping: false }; },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (!hold || hold.id !== e.pointerId || !e.buttons || reducedMotion()) return;
      const by = e.clientX - hold.x;
      if (!hold.tipping) {
        if (Math.abs(by) < SLOP) return;
        hold.tipping = true;
        stop();
        knocks([]);
        e.currentTarget.setPointerCapture(e.pointerId);
        trail([e.currentTarget]);
      }
      hold.lean = TIP * Math.tanh(by / 80);
      const el = rock(e.currentTarget);
      el?.style.setProperty("transform-origin", corner(e.currentTarget, hold.lean));
      el?.style.setProperty("rotate", `${hold.lean}deg`);
      coffee(e.currentTarget)?.style.setProperty("rotate", `${-hold.lean}deg`);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClick(e: MouseEvent<HTMLElement>) {
      const swiped = hold?.tipping; // a mouse clicks at the end of one too
      hold = null;
      if (swiped || onTap()) return;
      nudge(e);
    },
  };
}
