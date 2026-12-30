import { useEffect, useState } from "react";
import { Cup } from "./drink/Cup";
import { TAKEAWAY } from "./drink/glasses";
import { reducedMotion } from "./motionPrefs";

/** The welcome screens' cup, filled in three goes. It plays once; a tap plays it again. */
export function CupDemo({ label }: { label: string }) {
  const [round, setRound] = useState(0);
  const [poured, setPoured] = useState(() => (reducedMotion() ? 3 : 0));
  useEffect(() => {
    if (reducedMotion()) return;
    setPoured(0);
    const ids = [1, 2, 3].map((n) => setTimeout(() => setPoured(n), 200 + n * 650));
    return () => ids.forEach(clearTimeout);
  }, [round]);
  return <button type="button" className="welcome-demo" aria-label={label} onClick={() => setRound((r) => r + 1)}><Cup n={poured} size={130} bg steam /></button>;
}

/** The cup to go, standing on the same circle as the other one. */
export function TakeawayArt() {
  return (
    <span className="glass--disc welcome-takeaway" aria-hidden="true">
      <svg viewBox={TAKEAWAY.box.join(" ")} fill="#1f1f1f">
        <path d={TAKEAWAY.shade} opacity="0.1" />
        {TAKEAWAY.shape.map((d) => <path key={d} d={d} />)}
      </svg>
    </span>
  );
}
