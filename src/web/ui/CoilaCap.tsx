import { LETTERS } from "./letters";

/** The special one, with our name on it: an editor's (convex/edits.ts). Worth no points. Only a picture: say it in words nearby. */
export default function CoilaCap({ size = 48, turn = 0 }: { size?: number; turn?: number }) {
  return (
    <span className="cap cap--coila" aria-hidden="true" style={{ width: size, height: size, transform: turn ? `rotate(${turn}deg)` : undefined }}>
      <svg viewBox="0 0 100 100">
        <g transform="rotate(-18 50 50)">
          <ellipse cx="50" cy="50" rx="46" ry="32" fill="#c89b72" stroke="#1f1f1f" strokeWidth="5" />
          <g transform="translate(17 31.5) scale(.624)" fill="#1f1f1f">{LETTERS.map((d) => <path key={d} d={d} />)}</g>
        </g>
      </svg>
    </span>
  );
}
