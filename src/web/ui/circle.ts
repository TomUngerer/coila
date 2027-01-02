import { useLayoutEffect, useRef } from "react";
import { AWAY, lidOn, slideAway, slideIn, STILL } from "./clink";
import { reducedMotion } from "./motionPrefs";

/**
 * Between Today and the check-in steps, the steps' circles roll and Today's glass slides (clink.ts). Going on (starting,
 * confirming, logging) they go off to the right and the next ones come in from the left; cancelling or going back is the
 * other way round.
 * Leave with `rollAway(() => router…)`; what arrives rolls in by itself.
 */
type Side = "today" | "step";
let left: { side: Side; at: number } | null = null;
/** The way the last `rollAway` went, until the next page has arrived. */
let way: "on" | "back" | null = null;
/** A coffee was just logged: its cup is a new one. */
let fresh = false;
export const freshCup = () => { fresh = true; };
/** Today's cup has been on screen since the app opened: the first time, it slides in from the left. */
let shown = false;

const OUT = 360;
const IN = 520;
/** The lean the other way before setting off: how far, and for how much of the way out. */
const LEAN = 16;
const LEAN_PART = 0.4;
/** Between two circles of the steps, the one in front first. */
const GAP = 45;
/** Longer than this between the two (a slow screen, another page in between): it's just there. */
const FRESH = 700;
/** The app opening on Today: the circle grows for so long, and the cup sets off so long after it starts. */
const GROW = 420;
const CUP_AFTER = 300;

/** The steps' three circles, the one in front first. */
const circles = (el: HTMLElement, back: boolean) => {
  const all = [...(el.closest("ol")?.querySelectorAll<HTMLElement>(".steps-item") ?? [el])];
  return back ? all : all.reverse();
};

/** `x` px from its place, turned by as much as it rolls to get there. */
const rolled = (el: HTMLElement, x: number) => `translateX(${x}px) rotate(${x / (el.offsetWidth / 2)}rad)`;

/** How far it is to just past one edge of the screen. The steps keep their distances: the last of them has to be out too. */
function toEdge(all: HTMLElement[], edge: "left" | "right") {
  const screen = (all[0].closest(".screen") ?? document.documentElement).getBoundingClientRect();
  const rects = all.map((c) => c.getBoundingClientRect());
  return edge === "right" ? screen.right - Math.min(...rects.map((r) => r.left)) + 8 : screen.left - Math.max(...rects.map((r) => r.right)) - 8;
}

/** Put it on the circle itself. From step to step, the circles have their own move. */
export function useCircle<T extends HTMLElement>(side: Side) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = left;
    const back = (way ?? (side === "today" ? "back" : "on")) === "back"; // the phone's own back gesture doesn't say
    left = null;
    way = null;
    const isNew = fresh, first = side === "today" && !shown;
    if (side === "today") { fresh = false; shown = true; }
    if (first && !from && !reducedMotion()) {
      // The circle grows up from the ground, with a little overshoot, and the cup slides onto it as it settles.
      el.animate([
        { scale: 0, transformOrigin: "50% 100%", easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
        { scale: 1.04, transformOrigin: "50% 100%", offset: 0.75, easing: "ease-in-out" },
        { scale: 1, transformOrigin: "50% 100%" },
      ], { duration: GROW, fill: "backwards" });
      slideIn(el, 1, false, CUP_AFTER);
    }
    else if (from && from.side !== side && performance.now() - from.at < FRESH && !reducedMotion()) {
      if (side === "today") {
        slideIn(el, back ? -1 : 1);
        if (isNew) lidOn(el, STILL);
      }
      else {
        // The pin's own entrance is for when it doesn't roll in.
        el.closest("ol")?.getAnimations({ subtree: true }).forEach((a) => { if (a instanceof CSSAnimation) a.finish(); });
        const all = circles(el, back);
        const x = toEdge(all, back ? "right" : "left");
        all.forEach((c, i) => c.animate([{ transform: rolled(c, x) }, { transform: rolled(c, 0) }], { duration: IN, delay: i * GAP, easing: "cubic-bezier(0.2, 0.75, 0.3, 1)", fill: "backwards" }));
      }
    }
    return () => { left = { side, at: performance.now() }; };
  }, [side]);
  return ref;
}

let leaving = false;
/** Rolls the circles on screen away, or slides the glass, then goes. `back`: cancelling, or going back. */
export function rollAway(go: () => void, back = false) {
  if (leaving) return;
  const el = [...document.querySelectorAll<HTMLElement>(".today-glass .glass, .steps-item[aria-current]")].find((e) => e.offsetWidth);
  way = back ? "back" : "on";
  if (!el || reducedMotion()) return go();
  leaving = true;
  if (el.matches(".glass")) return leave(slideAway(el, back ? -1 : 1), AWAY, go);
  const all = circles(el, back);
  const x = toEdge(all, back ? "left" : "right");
  leave(all.map((c) => c.animate([
    { transform: rolled(c, 0), easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
    { transform: rolled(c, back ? LEAN : -LEAN), offset: LEAN_PART, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
    { transform: rolled(c, x) },
  ], { duration: OUT, fill: "forwards" })), OUT, go);
}

function leave(moves: Animation[], after: number, go: () => void) {
  setTimeout(() => {
    leaving = false;
    go();
    setTimeout(() => moves.forEach((m) => m.cancel()), 500); // still here after all: show it again
  }, after);
}
