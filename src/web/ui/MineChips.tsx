import Icon from "./Icon";
import { haptic } from "./haptics";
import { t } from "./i18n";
import { CountUp } from "./motion";
import type { Mine } from "./mine";

/** `counts`: within the picked category; `total`: in all of them. */
export type MineFilter = { counts: Record<Mine, number>; total?: Record<Mine, number>; value: Mine | null; onChange: (m: Mine | null) => void; done: string };

/** Filter chips for your own marks, each with how many; one you've never used isn't shown, one with none here is dim. */
export default function MineChips({ counts, total = counts, value, onChange, done }: MineFilter) {
  const all: [Mine, string, string, string][] = [["liked", "heart", "place-mark--liked", t("Like")], ["not", "face-meh", "place-mark--not", t("Not for me")], ["done", "check", "", done]];
  return all.filter(([m]) => total[m] > 0 || value === m).map(([m, icon, tone, label]) => (
    <button key={m} type="button" className="map-chip" aria-label={`${label} (${counts[m]})`} title={label} aria-pressed={value === m} disabled={!counts[m] && value !== m} onClick={() => { haptic("tick"); onChange(value === m ? null : m); }}>
      <Icon name={icon} className={`place-mark ${tone}`} />{m === "done" ? <span>{t(done === t("You've had it") ? "Had" : "Been")}</span> : null}<span className="map-chip-n"><CountUp value={counts[m]} ms={350} /></span>
    </button>
  ));
}
