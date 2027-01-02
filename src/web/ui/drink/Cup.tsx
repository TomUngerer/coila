import { useEffect, useId, useState, type CSSProperties, type HTMLAttributes, type Ref } from "react";
import { tappable } from "../clink";
import { CountUp } from "../motion";
import { coffeeWord } from "../i18n";
import { useMounted } from "../motionPrefs";
import { CUP, FULL, TAKEAWAY } from "./glasses";

/** What was in Today's cup when it was last on screen: it comes back with it, and only what's new is poured. */
let shown = 0;

/** Today's cup, or the one to go: empty until your first coffee, then full. The circle stays when the page changes; only the cup on it moves (clink.ts). */
export function TodayCup({ n = 0, toGo, size = 80, ref, touch }: { n?: number; toGo?: boolean; size?: number; ref?: Ref<HTMLSpanElement>; touch?: HTMLAttributes<HTMLSpanElement> }) {
  const poured = useMounted();
  const [before] = useState(() => Math.min(shown, n));
  useEffect(() => { shown = n; }, [n]);
  return (
    <span ref={ref} {...touch} className="glass glass--disc glass--lit" data-empty style={{ width: size * 1.3, height: size * 1.3 }} aria-hidden="true">
      <Drawn key={toGo ? "to go" : "cup"} it={toGo ? TAKEAWAY : CUP} fill={Math.min((poured ? n : before) / FULL, 1)} size={size} steam />
    </span>
  );
}

/** A cup that fills with `n` coffees. Another `round` is another cup, poured already, on the same circle. `steam`: it steams once full. */
export function Cup({ n = 0, size = 80, bg = false, round, steam }: { n?: number; size?: number; bg?: boolean; round?: string; steam?: boolean }) {
  const on = useMounted();
  return (
    <span {...(bg ? {} : tappable)} className={bg ? "glass glass--disc" : "glass glass--disc glass--bare glass--lit"} data-empty style={{ width: size * 1.3, height: size * 1.3 }} aria-hidden="true">
      <Drawn key={round} fill={on ? Math.min(n / FULL, 1) : 0} size={size} steam={steam} />
    </span>
  );
}

/** A wisp of steam: full in the middle, a point at each end. The second one is its mirror image. */
const WISP = "M5 30C-2 22 8 17 3.4 10C1.4 6 4 3 6.5 0C5.6 4 5.6 6 7.6 10C12.5 18 3.5 22 5 30Z";

function Drawn({ it = CUP, fill, size, steam }: { it?: typeof CUP | typeof TAKEAWAY; fill: number; size: number; steam?: boolean }) {
  const id = useId();
  // `px`: a unit of its drawing on screen; `one`: of the cup's, for what's the same size on both.
  const [x, , w, h] = it.box, px = (size * it.tall) / h, one = (size * CUP.tall) / CUP.box[3], foot = it.foot * px, side = size * 1.3, box = { width: side, height: side };
  const middle = x + w / 2, far = w * 3;
  const full = fill === 1, lid = "paper" in it ? (full ? "off" : "on") : undefined, rim = "rim" in it ? it.rim : 0;
  // Off, the lid lies on the ground: the cup rocks without it. It hops there, unless it was off already when the cup appeared.
  const [was, setWas] = useState(lid), [hop, setHop] = useState(false);
  if (was !== lid) { setWas(lid); setHop(lid === "off"); }
  const top = "paper" in it ? <path className="cup-lid" data-open={full || undefined} data-hop={(full && hop) || undefined} d={it.shape[1]} fill="#1f1f1f" /> : null;
  return (
    <span className="glass glass-in" data-lid={lid} data-full={full || undefined} style={{ ...box, translate: "nudge" in it ? `${it.nudge * size}px` : undefined }}>
      {/* The shadow stays put while the cup rocks (clink.ts). */}
      <span className="glass-shadow" style={{ width: foot * 1.1, height: size * 0.047, left: (side - foot * 1.1) / 2 + (it.middle - middle) * px, top: size * 1.275 }} />
      {/* It comes up from behind the rim, never seen through the glass. It goes where the rim goes, and trails behind (clink.ts). */}
      {steam && full ? (
        <span className="steam-on" style={box}>
          <span className="steam" style={{ width: 25 * one, height: 26 * one, left: side / 2 + (it.middle - middle) * px - 12.5 * one, bottom: (h - rim) * px - 3 * one }}>
            {[0, 1].map((n) => <svg key={n} viewBox="0 0 10 30" preserveAspectRatio="none"><path d={WISP} transform={n === 1 ? "translate(10) scale(-1 1)" : undefined} /></svg>)}
          </span>
        </span>
      ) : null}
      <span className="glass glass-cast" style={box}>
        {full && top ? <span className="glass glass-floor" style={box}><svg viewBox={it.box.join(" ")} height={h * px} width={w * px}>{top}</svg></span> : null}
        <span className="glass glass-rock" data-foot={(50 * foot) / side} style={box}>
          <svg viewBox={it.box.join(" ")} height={h * px} width={w * px}>
            {"paper" in it ? <>{full ? null : top}<Paper it={it} /></> : <>
            <path className="glass-pane" d={it.inside} fill="none" />
            <clipPath id={id}><path d={it.inside} /></clipPath>
            <g clipPath={`url(#${id})`}>
              {/* Wider and deeper than the cup, so it stays level while the cup tips. */}
              {/* Empty, it's under the whole drawing: tipped, no corner of the cup dips into it. Drunk up, it goes down there
                  too, and the first coffee rises from there. */}
              <g className="glass-drink" data-level data-dry={`0 ${it.box[1] + h}px`} style={{ translate: `0 ${fill > 0 ? it.empty + 2 / px + (it.full - it.empty - 2 / px) * fill : it.box[1] + h}px` }}>
                <rect x={middle - far} width={far * 2} height={far} fill="#c89b72" />
                <rect x={middle - far} width={far * 2} height={2.5 / px} fill="#e6c9a8" />
              </g>
            </g>
            <path className="glass-shade" d={it.shade} fill="#1f1f1f" opacity="0.2" />
            {it.shape.map((d) => <path key={d} d={d} fill="#1f1f1f" />)}
            </>}
          </svg>
        </span>
      </span>
    </span>
  );
}

/**
 * The cup to go: you can't see what's in it, but its lid says. On until it's full, then it hops off, beside the cup,
 * and the steam comes out. This is the cup without it.
 */
function Paper({ it }: { it: typeof TAKEAWAY }) {
  const [body, , sleeve] = it.shape;
  return (
    <>
      <path d={it.paper} fill="#f5f0e9" />
      <path d={sleeve} fill={it.sleeve} />
      <path d={it.shade} fill="#1f1f1f" opacity="0.1" />
      <path d={body} fill="#1f1f1f" />
    </>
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
