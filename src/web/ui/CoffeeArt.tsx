import { useId } from "react";
import { PART, type Coffee } from "@/constants/coffees";
import { CUP } from "./drink/glasses";

/** For the iced ones: a straight glass with two ice cubes. No handle, so its box is around its own middle. */
const ICED = {
  box: [4.7, 13.33, 69.4, 53.3],
  inside: "M20 16H58.8L55.4 63.8H23.4Z",
  shade: "M46.6 16H58.8L55.4 63.8H46.6Z",
  empty: 61.4, full: 25,
  ice: [[27.5, 20.5, -14], [40, 24, 12]],
};

/** A coffee in layers, from the bottom up: in the logo's cup, as full as it's served, or in a glass when it's iced. `shade`: the stripe on its right. */
export default function CoffeeArt({ coffee, width, shade, ink = "currentColor" }: { coffee: Coffee; width?: number; shade?: boolean; ink?: string }) {
  const id = useId();
  const it = coffee.iced ? ICED : CUP, [x, , w, h] = it.box, deep = (it.empty - it.full) * (coffee.full ?? 1);
  let below = 0;
  return (
    <svg viewBox={it.box.join(" ")} width={width} height={width && (width * h) / w} aria-hidden="true">
      <clipPath id={id}><path d={it.inside} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {/* The bottom one goes on under the cup's rounded foot. */}
        {coffee.parts.map(([part, n], i) => { const y = it.empty - (deep * (below += n)) / 100; return <rect key={part} x={x} width={w} y={y} height={i ? (deep * n) / 100 + 0.3 : w} fill={PART[part].colour} />; })}
        {coffee.iced ? ICED.ice.map(([cx, cy, turn]) => <rect key={cx} x={cx} y={cy} width="12" height="12" rx="2.4" fill="#ffffff" fillOpacity="0.72" stroke="#1f1f1f" strokeOpacity="0.28" strokeWidth="1.4" transform={`rotate(${turn} ${cx + 6} ${cy + 6})`} />) : null}
      </g>
      {shade ? <path d={it.shade} fill="#1f1f1f" opacity="0.12" /> : null}
      {coffee.iced ? <path d={ICED.inside} fill="none" stroke={ink} strokeWidth="5.4" strokeLinejoin="round" /> : <>{CUP.shape.map((d) => <path key={d} d={d} fill={ink} />)}{/* over the edge of the coffee: no gap shows */}<path d={CUP.inside} fill="none" stroke={ink} strokeWidth="1.2" /></>}
    </svg>
  );
}
