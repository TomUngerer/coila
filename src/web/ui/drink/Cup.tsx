import { useEffect, useId, useState, type CSSProperties, type HTMLAttributes, type Ref } from "react";
import { tappable } from "../clink";
import { CountUp } from "../motion";
import { coffeeWord } from "../i18n";
import { useMounted } from "../motionPrefs";
import { CUP, FULL } from "./glasses";

/** What was in Today's cup when it was last on screen: it comes back with it, and only what's new is poured. */
let shown = 0;

/** Today's cup: a third fuller with each coffee. The circle stays when the page changes; only the cup on it moves (clink.ts). */
export function TodayCup({ n = 0, size = 80, ref, touch }: { n?: number; size?: number; ref?: Ref<HTMLSpanElement>; touch?: HTMLAttributes<HTMLSpanElement> }) {
  const poured = useMounted();
  const [before] = useState(() => Math.min(shown, n));
  useEffect(() => { shown = n; }, [n]);
  return (
    <span ref={ref} {...touch} className="glass glass--disc glass--lit" data-empty style={{ width: size * 1.3, height: size * 1.3 }} aria-hidden="true">
      <Drawn fill={Math.min((poured ? n : before) / FULL, 1)} size={size} />
    </span>
  );
}

/** A cup that fills with `n` coffees. Another `round` is another cup, poured already, on the same circle. */
export function Cup({ n = 0, size = 80, bg = false, round }: { n?: number; size?: number; bg?: boolean; round?: string }) {
  const on = useMounted();
  return (
    <span {...(bg ? {} : tappable)} className={bg ? "glass glass--disc" : "glass glass--disc glass--bare glass--lit"} data-empty style={{ width: size * 1.3, height: size * 1.3 }} aria-hidden="true">
      <Drawn key={round} fill={on ? Math.min(n / FULL, 1) : 0} size={size} />
    </span>
  );
}

function Drawn({ fill, size }: { fill: number; size: number }) {
  const id = useId();
  const [x, , w, h] = CUP.box, px = (size * CUP.tall) / h, foot = CUP.foot * px, side = size * 1.3, box = { width: side, height: side };
  const none = CUP.empty + 2 / px, middle = x + w / 2, far = w * 3;
  return (
    <span className="glass glass-in" style={box}>
      {/* The shadow stays put while the cup rocks (clink.ts). */}
      <span className="glass-shadow" style={{ width: foot * 1.1, height: size * 0.047, left: (side - foot * 1.1) / 2 + 5 * px, top: size * 1.275 }} />
      <span className="glass glass-rock" data-foot={(50 * foot) / side} style={box}>
        <svg viewBox={CUP.box.join(" ")} height={h * px} width={w * px}>
          <path className="glass-pane" d={CUP.inside} fill="none" />
          <clipPath id={id}><path d={CUP.inside} /></clipPath>
          <g clipPath={`url(#${id})`}>
            {/* Wider and deeper than the cup, so it stays level while the cup tips. */}
            <g className="glass-drink" data-level style={{ translate: `0 ${none + (CUP.full - none) * fill}px` }}>
              <rect x={middle - far} width={far * 2} height={far} fill="#c89b72" />
              <rect x={middle - far} width={far * 2} height={2.5 / px} fill="#e6c9a8" />
            </g>
          </g>
          <path className="glass-shade" d={CUP.shade} fill="#1f1f1f" opacity="0.2" />
          {CUP.shape.map((d) => <path key={d} d={d} fill="#1f1f1f" />)}
        </svg>
      </span>
    </span>
  );
}

/** A period's coffees: the cup, and how many under it. `round`: what it's the total of, when that changes. */
export default function CoffeeAmount({ n = 0, size = 80, round }: { n: number; size?: number; round?: string }) {
  return (
    <div className="amount" role="img" aria-label={`${n} ${coffeeWord(n)}`} style={{ "--around": `${size * 0.28}px` } as CSSProperties}>
      <figure className="amount-part" aria-hidden="true">
        <Cup n={n} size={size} round={round} />
        <figcaption><b><CountUp value={n} pop /></b> {coffeeWord(n)}</figcaption>
      </figure>
    </div>
  );
}
