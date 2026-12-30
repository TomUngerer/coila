import type { CapColour } from "../../../convex/lib/caps";
import { BEAN } from "./bean";

/** From raw to dark, then the gold one: the bean's face, its side, the light on it and its groove. The dark one is the designer's. */
const ROAST: Record<CapColour, [face: string, side: string, shine: string, groove: string]> = {
  green: ["#a9b58a", "#7a875c", "#eff3e2", "#3c4728"],
  blonde: ["#cfa274", "#a27648", "#fcefdf", "#573819"],
  medium: ["#99663c", "#6d4323", "#f9e5d3", "#2f1a0c"],
  dark: ["#644739", "#41271e", "#f7e3d5", "#1f1f1f"],
  gold: ["#f0c443", "#c4921b", "#fff4cb", "#694c05"],
};

/**
 * A coffee bean, earned by improving places and coffees. The darker its roast, the more it's worth.
 * `print`: its worth, on it, leaning as it does. `turn`: how it lies, in degrees (a pile). Only a picture: say it in words nearby.
 */
export default function Cap({ colour, print, size = 48, turn = 0 }: { colour: CapColour; print?: number; size?: number; turn?: number }) {
  const [face, side, shine, groove] = ROAST[colour];
  return (
    <span className="cap" data-colour={colour} aria-hidden="true" style={{ width: size, height: size, transform: turn ? `rotate(${turn}deg)` : undefined }}>
      <svg viewBox="0 0 100 100">
        <g transform="translate(11.9 1.4) scale(.1155)">
          <path d={BEAN.side} fill={side} />
          <path d={BEAN.face} fill={face} />
          {/* The far glint would run through a number. */}
          {BEAN.shine.slice(0, print === undefined ? 2 : 1).map((d) => <path key={d.slice(0, 20)} d={d} fill={shine} />)}
          {print === undefined ? <path d={BEAN.groove} fill={groove} /> : null}
          <path d={BEAN.ring} fill="#1f1f1f" />
        </g>
        {print === undefined ? null : <text transform="translate(56 49.5) rotate(-20) skewX(-10)" textAnchor="middle" dominantBaseline="central" style={{ font: `400 ${print < 10 ? 42 : 31}px var(--font)` }}>{print}</text>}
      </svg>
    </span>
  );
}
