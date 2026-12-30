/** The logo: its drawing (public/logo.svg) and its word, "COILÀ", drawn as shapes so no font is needed. */
import type { CSSProperties } from "react";
import { LETTERS } from "./letters";

/** Decorative: name it where it's a link. */
export default function Logo({ size }: { size: number }) {
  return <img src="/logo.svg" alt="" width={size} height={size} className="logo" style={{ "--logo": `${size}px` } as CSSProperties} />;
}

/** The word alone, in the text colour. `height` is with the accent, but the box is the letters' own: the accent sticks out above, so centring it centres the letters. */
export function Wordmark({ height }: { height: number }) {
  return (
    <svg className="wordmark" viewBox="0 11.23 105.8 34.76" height={(height * 34.76) / 45.99} width={(height * 105.8) / 45.99} fill="currentColor" role="img" aria-label="Coilà">
      {LETTERS.map((d, i) => <path key={i} d={d} style={{ animationDelay: `${i * 0.12}s` }} />)}
    </svg>
  );
}
