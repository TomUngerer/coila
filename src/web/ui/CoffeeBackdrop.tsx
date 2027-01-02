import { useEffect, useRef } from "react";
import { CLINK } from "./clink";
import { reducedMotion } from "./motionPrefs";

const MAX_SLOPE = 0.55;
/** How quickly the coffee swings back level, and how soon it calms down (1: no swinging at all). */
const SWING = 6.5, CALM = 0.55;
/** How much of the coffee shows: the page reads through it. */
const STRONG = 0.42;
/** So many coffees in a day empty it, all but a last drop. */
const EMPTY_AT = 6, DROP = 0.08;
/** The level as it was when Today was last open: coming back to it doesn't pour a new one. */
let level: number | null = null;
/** The first time Today opens, the coffee pours in with the cup: up from the bottom, as long as the cup takes (0.6s, `.glass-drink`). */
let poured = false;
const POUR = 0.7;

/** One flat colour, by theme. */
const COFFEE = { light: "#96663d", dark: "#4d2f17" };

/**
 * A cup of coffee behind Today: up near the top bar in the morning, lower with every coffee (`n`, today's). It stays level as
 * the phone tilts, sloshes, and settles; then it's dead still and draws nothing.
 */
export default function CoffeeBackdrop({ n }: { n: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wake = useRef((_knock?: boolean) => {});
  useEffect(() => {
    const before = level;
    level = Math.max(DROP, 1 - n / EMPTY_AT);
    wake.current(before !== null && level < before);
  }, [n]);

  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const calm = reducedMotion();
    let W = 0, H = 0, full = 0, dpr = 1, frame = 0, last = 0, slope = 0, aim = 0, height = -1;
    let lean = 0, sway = 0; // how far the surface leans now, and how fast that's changing
    let pour = -1; // seconds into the first pour; -1 when there's none

    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = el.clientWidth; H = el.clientHeight;
      el.width = W * dpr; el.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      full = H - 118;
    };
    const goal = () => full * (level ?? 0);
    /** The surface: one smooth line, bending only a little while it swings. */
    const top = (x: number) => { const u = x / W - 0.5; return H - height - W * (lean * u + 0.01 * sway * Math.sin(2 * Math.PI * u)); };

    /** The coffee follows the tilt as one: a little past it, back, and still. */
    const step = (dt: number) => {
      if (pour >= 0) {
        // Fast at first, easing in to its level, as the cup does.
        pour = Math.min(POUR, pour + dt);
        height = goal() * (1 - (1 - pour / POUR) ** 3);
        if (pour === POUR) pour = -1;
      } else height += (goal() - height) * Math.min(1, dt * 1.6);
      sway += ((slope - lean) * SWING * SWING - 2 * CALM * SWING * sway) * dt;
      lean += sway * dt;
      return pour >= 0 || Math.abs(goal() - height) > 0.5 || Math.abs(sway) > 0.008 || Math.abs(slope - lean) > 0.001;
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.beginPath();
      for (let x = 0; x < W + 3; x += 3) ctx.lineTo(x, top(x));
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.globalAlpha = STRONG;
      ctx.fillStyle = COFFEE[getComputedStyle(el).getPropertyValue("--backdrop-dark").trim() === "1" ? "dark" : "light"];
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
      last = now;
      let moving = false;
      for (let k = 0; k < 4; k++) moving = step(dt / 4) || moving; // small steps: the waves stay steady
      draw();
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    wake.current = (knock) => {
      if (level === null) return;
      if (height < 0) {
        height = goal();
        // Poured once a page load: the surface rocks a little as it comes up, then settles.
        if (!poured && !calm) { height = 0; pour = 0; sway += 0.35; }
        poured = true;
      }
      if (calm) { height = goal(); draw(); return; }
      // A coffee gone: the rest rocks.
      if (knock) sway += 0.5;
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    };
    const tilt = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null) return;
      // Level with the ground: lying flat there's hardly any "down" on the screen, so it barely leans.
      const to = Math.max(-MAX_SLOPE, Math.min(MAX_SLOPE, -a.x / (Math.sign(a.y || 1) * Math.max(Math.abs(a.y), 5))));
      // A phone at rest still trembles by a hair: only a real lean counts, or it would never lie still.
      if (Math.abs(to - aim) > 0.02) aim = to;
      const off = aim - slope;
      if (Math.abs(off) < 0.002) return;
      slope += off * 0.25;
      wake.current();
    };
    size();
    wake.current();
    // A tap on the cup: it rocks.
    const knocked = () => wake.current(true);
    const resized = () => { size(); wake.current(); };
    addEventListener("resize", resized);
    if (!calm) { addEventListener("devicemotion", tilt); addEventListener(CLINK, knocked); }
    return () => { cancelAnimationFrame(frame); wake.current = () => {}; removeEventListener("resize", resized); removeEventListener("devicemotion", tilt); removeEventListener(CLINK, knocked); };
  }, []);
  return <canvas className="coffee-backdrop" ref={canvas} aria-hidden="true" />;
}
