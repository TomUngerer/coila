import { BEAN } from "./bean";

/** Burgundy: none of the roasts has it. */
const FACE = "#7a1f35", SIDE = "#4f0f20";

/** The special one, with a slight glow (app.css): an editor's (convex/edits.ts). Worth no points. Only a picture: say it in words nearby. */
export default function CoilaCap({ size = 48, turn = 0 }: { size?: number; turn?: number }) {
  return (
    <span className="cap cap--coila" aria-hidden="true" style={{ width: size, height: size, transform: turn ? `rotate(${turn}deg)` : undefined }}>
      <svg viewBox="0 0 100 100">
        <g transform="translate(11.9 1.4) scale(.1155)">
          <path d={BEAN.side} fill={SIDE} />
          <path d={BEAN.face} fill={FACE} />
          {BEAN.shine.map((d) => <path key={d.slice(0, 20)} d={d} fill="#f6d5da" />)}
          <path d={BEAN.groove} fill="#29060f" />
          <path d={BEAN.ring} fill="#1f1f1f" />
        </g>
      </svg>
    </span>
  );
}
