import type { CapColour } from "../../../convex/lib/caps";
import { BEAN, ROAST } from "./bean";

/**
 * A coffee bean: one for each café someone goes to, darker as they go back (convex/lib/caps.ts).
 * `turn`: how it lies, in degrees (a pile). Only a picture: say it in words nearby.
 */
export default function Cap({ colour, size = 48, turn = 0 }: { colour: CapColour; size?: number; turn?: number }) {
  const [face, side, shine, groove] = ROAST[colour];
  return (
    <span className="cap" data-colour={colour} aria-hidden="true" style={{ width: size, height: size, transform: turn ? `rotate(${turn}deg)` : undefined }}>
      <svg viewBox="0 0 100 100">
        <g transform="translate(11.9 1.4) scale(.1155)">
          <path d={BEAN.side} fill={side} />
          <path d={BEAN.face} fill={face} />
          {BEAN.shine.map((d) => <path key={d.slice(0, 20)} d={d} fill={shine} />)}
          <path d={BEAN.groove} fill={groove} />
          <path d={BEAN.ring} fill="#1f1f1f" />
        </g>
      </svg>
    </span>
  );
}
