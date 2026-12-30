import { useEffect, useRef } from "react";
import { CLINK } from "./clink";
import { reducedMotion } from "./motionPrefs";

const COLS = 40;
const MAX_SLOPE = 0.55;
/** How quickly the coffee swings back level, and how soon it calms down (1: no swinging at all). */
const SWING = 6.5, CALM = 0.55;
/** The crema's depth on a full cup; it thins as the cup empties. */
const CREMA = 30;
/** Its edges are a soft, uneven wave, this high at most. It moves with the coffee, not by itself. */
const WAVE = 5;
const wave = (x: number, shift: number) => WAVE * (0.62 * Math.sin(x / 21 + shift) + 0.38 * Math.sin(x / 12.5 + shift * 2.3));
/** How much of the coffee shows: the page reads through it. */
const STRONG = 0.42;
/** So many coffees in a day empty it, all but a last drop. */
const EMPTY_AT = 6, DROP = 0.08;
/** The level as it was when Today was last open: coming back to it doesn't pour a new one. */
let level: number | null = null;

/** The same colour, gone: fading to "transparent" goes through black. */
const faded = (rgba: string) => rgba.replace(/[\d.]+\)$/, "0)");
/** Colours by theme: coffee from the top down, then the crema. */
const LOOK = {
  light: { coffee: ["#b98a60", "#96663d", "#6b4425"], edge: "rgba(70, 36, 10, 0.34)", glow: "rgba(255, 232, 204, 0.5)", crema: "#e2bd95" },
  dark: { coffee: ["#6e4727", "#4d2f17", "#2b1809"], edge: "rgba(12, 6, 0, 0.55)", glow: "rgba(214, 160, 108, 0.24)", crema: "#8d6440" },
};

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

    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = el.clientWidth; H = el.clientHeight;
      el.width = W * dpr; el.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      full = H - 118 - WAVE;
    };
    const goal = () => full * (level ?? 0);
    /** The surface: one smooth line, bending only a little while it swings. */
    const top = (x: number) => { const u = x / W - 0.5; return H - height - W * (lean * u + 0.01 * sway * Math.sin(2 * Math.PI * u)); };

    /** The coffee follows the tilt as one: a little past it, back, and still. */
    const step = (dt: number) => {
      height += (goal() - height) * Math.min(1, dt * 1.6);
      sway += ((slope - lean) * SWING * SWING - 2 * CALM * SWING * sway) * dt;
      lean += sway * dt;
      return Math.abs(goal() - height) > 0.5 || Math.abs(sway) > 0.008 || Math.abs(slope - lean) > 0.001;
    };

    const draw = () => {
      const look = LOOK[getComputedStyle(el).getPropertyValue("--backdrop-dark").trim() === "1" ? "dark" : "light"];
      const surface = H - height, room = 0.25 + 0.75 * Math.min(1, Math.max(0, height / full) / 0.7), depth = CREMA * room;
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x < W + 3; x += 3) ctx.lineTo(x, top(x) + room * wave(x, 0.6));
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.clip();
      const g = ctx.createLinearGradient(0, surface, 0, H);
      look.coffee.forEach((c, i) => g.addColorStop(i / 2, c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Round, like a cup: darker at the sides, with the light coming in on the left.
      const sides = ctx.createLinearGradient(0, 0, W, 0);
      sides.addColorStop(0, look.edge); sides.addColorStop(0.16, faded(look.edge)); sides.addColorStop(0.84, faded(look.edge)); sides.addColorStop(1, look.edge);
      ctx.fillStyle = sides;
      ctx.fillRect(0, 0, W, H);
      const light = ctx.createRadialGradient(W * 0.3, surface + height * 0.25, 0, W * 0.3, surface + height * 0.25, Math.max(W, height) * 0.62);
      light.addColorStop(0, look.glow); light.addColorStop(1, faded(look.glow));
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, W, H);
      // The crema: a paler band along the top, uneven underneath.
      ctx.beginPath();
      for (let i = 0; i <= COLS; i++) { const x = (i / COLS) * W; ctx.lineTo(x, top(x) - WAVE * 2); }
      for (let i = COLS; i >= 0; i--) { const x = (i / COLS) * W; ctx.lineTo(x, top(x) + depth + room * wave(x, 3.9)); }
      ctx.closePath();
      ctx.fillStyle = look.crema;
      ctx.fill();
      ctx.restore();
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = `rgba(0, 0, 0, ${STRONG})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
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
      if (height < 0) height = goal();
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
