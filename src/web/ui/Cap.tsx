import type { CapColour } from "../../../convex/lib/caps";

/** From raw to dark, then the gold one: the bean, its shade, its groove. */
const ROAST: Record<CapColour, [string, string, string]> = {
  green: ["#a9b58a", "#8d9a6d", "#66724a"],
  blonde: ["#cfa274", "#b18559", "#80592f"],
  medium: ["#99663c", "#7d4f2b", "#4f2e14"],
  dark: ["#553420", "#402515", "#1f1008"],
  gold: ["#f0c443", "#d3a324", "#94700f"],
};

/**
 * A coffee bean, earned by improving places and coffees. The darker its roast, the more it's worth.
 * `print`: its worth, on it. `turn`: how it lies, in degrees (a pile). Only a picture: say it in words nearby.
 */
export default function Cap({ colour, print, size = 48, turn = 0 }: { colour: CapColour; print?: number; size?: number; turn?: number }) {
  const [bean, shade, groove] = ROAST[colour];
  return (
    <span className="cap" data-colour={colour} aria-hidden="true" style={{ width: size, height: size, transform: turn ? `rotate(${turn}deg)` : undefined }}>
      <svg viewBox="0 0 100 100">
        <g transform="rotate(38 50 50)">
          <ellipse cx="50" cy="50" rx="32" ry="45" fill={bean} />
          <path d="M50 5C68 5 82 25 82 50S68 95 50 95C64 82 70 67 70 50S64 18 50 5Z" fill={shade} />
          {print === undefined ? <path d="M51 6C40 24 42 38 50 50S60 76 49 94" fill="none" stroke={groove} strokeWidth="6" strokeLinecap="round" /> : null}
        </g>
        {print === undefined ? null : <text x="50" y="52" textAnchor="middle" dominantBaseline="central" style={{ font: `400 ${print < 10 ? 46 : 40}px var(--font)` }}>{print}</text>}
      </svg>
    </span>
  );
}
