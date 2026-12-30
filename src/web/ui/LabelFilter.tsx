import PressButton from "./PressButton";
import { useState } from "react";
import type { Attribute } from "@/api/attributes/attributes";
import { amenityGroups } from "./amenityGroups";
import BigButton from "./BigButton";
import Icon from "./Icon";
import Sheet from "./Sheet";
import { haptic } from "./haptics";
import { t } from "./i18n";
import { CountUp } from "./motion";
import { withLabels } from "./labels";

/** `list`: what the other filters leave; `all`: everything. Both carry the numbers of their labels. */
export type Labels = { kind: "drinks" | "places"; options: Attribute[]; value: number[]; onChange: (ids: number[]) => void; list: any[]; all: any[] };

/**
 * The chip that opens the amenities (or a drink's labels) to tick: what's listed has all of the ticked ones. Each says how
 * many it would leave; one that nothing has yet isn't offered.
 */
export default function LabelFilter({ kind, options, value, onChange, list, all }: Labels) {
  const [open, setOpen] = useState(false);
  const used = options.filter((a) => value.includes(a.id) || all.some((x) => x.attributes?.includes(a.id)));
  if (!used.length) return null;
  const left = withLabels(list, value);
  const groups = kind === "places" ? amenityGroups(used) : [{ title: "", items: used }];
  const n = left.length;
  return (
    <>
      <PressButton className="map-chip" aria-haspopup="dialog" aria-expanded={open} aria-pressed={value.length > 0} onClick={() => setOpen(true)}>
        <Icon name="sliders" size={14} /> {t("Filter")}{value.length ? <span className="map-chip-n">{value.length}</span> : null}
      </PressButton>
      <Sheet open={open} onClose={() => setOpen(false)} title={t(kind === "places" ? "Places with" : "Coffees that are")}>
        <div className="form amenity-groups label-filter">
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title ? t(g.title) : undefined}>
              {g.title ? <p aria-hidden="true">{t(g.title)}</p> : null}
              <div className="row-wrap">
                {g.items.map((a) => {
                  const on = value.includes(a.id);
                  const count = left.filter((x) => x.attributes?.includes(a.id)).length;
                  return (
                    <button key={a.id} type="button" className="chip" aria-pressed={on} disabled={!count && !on} onClick={() => { haptic("tick"); onChange(on ? value.filter((x) => x !== a.id) : [...value, a.id]); }}>
                      <i className={`fa-solid fa-${a.icon || "question"}`} aria-hidden="true" /> {t(a.name)} <span className="map-chip-n"><CountUp value={count} ms={350} /></span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="label-filter-foot">
          <BigButton onClick={() => setOpen(false)}>{kind === "places" ? (n === 1 ? t("Show 1 place") : t("Show %{n} places", { n })) : n === 1 ? t("Show 1 coffee") : t("Show %{n} coffees", { n })}</BigButton>
          <button type="button" className="step-cancel" disabled={!value.length} onClick={() => { haptic("tick"); onChange([]); }}>{t("Clear")}</button>
        </div>
      </Sheet>
    </>
  );
}
