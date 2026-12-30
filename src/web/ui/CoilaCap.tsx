import { BEAN, BEAN_NAME } from "./bean";

/** The special one, with our name on it: an editor's (convex/edits.ts). Worth no points. Only a picture: say it in words nearby. */
export default function CoilaCap({ size = 48, turn = 0 }: { size?: number; turn?: number }) {
  return (
    <span className="cap cap--coila" aria-hidden="true" style={{ width: size, height: size, transform: turn ? `rotate(${turn}deg)` : undefined }}>
      <svg viewBox="0 0 100 100">
        <g transform="translate(11.9 1.4) scale(.1155)">
          <path d={BEAN.side} fill="#a27648" />
          <path d={BEAN.face} fill="#c89b72" />
          {BEAN.shine.map((d) => <path key={d.slice(0, 20)} d={d} fill="#fcefdf" />)}
          <g fill="#1f1f1f">{BEAN_NAME.map((d) => <path key={d.slice(0, 20)} d={d} />)}</g>
          <path d={BEAN.ring} fill="#1f1f1f" />
        </g>
      </svg>
    </span>
  );
}
