import { useId } from "react";
import { COFFEES, PART } from "@/constants/coffees";
import useStrings from "@/constants/strings";
import { CUP } from "./drink/glasses";
import { t } from "./i18n";

/** What's in a coffee, as layers in the logo's cup, and a few words about it. Nothing for one that members added. */
export default function Recipe({ name }: { name: string }) {
  const { language } = useStrings();
  const id = useId();
  const coffee = COFFEES[name];
  if (!coffee) return null;
  const [x, , w] = CUP.box, deep = CUP.empty - CUP.full;
  let below = 0;
  const layers = coffee.parts.map(([part, n]) => ({ part, n, y: CUP.empty - (deep * (below += n)) / 100 }));
  return (
    <section className="recipe" aria-label={t("What's in it")}>
      <div className="recipe-top">
        <span className="recipe-cup" aria-hidden="true">
          <svg viewBox={CUP.box.join(" ")}>
            <clipPath id={id}><path d={CUP.inside} /></clipPath>
            <g clipPath={`url(#${id})`}>
              {/* The bottom one goes on under the cup's rounded foot. */}
              {layers.map((l, i) => <rect key={l.part} x={x} width={w} y={l.y} height={i ? (deep * l.n) / 100 + 0.3 : w} fill={PART[l.part].colour} />)}
            </g>
            <path d={CUP.shade} fill="#1f1f1f" opacity="0.12" />
            {CUP.shape.map((d) => <path key={d} d={d} fill="#1f1f1f" />)}
          </svg>
        </span>
        {/* In the order they're seen: the top of the cup first. */}
        <ul className="recipe-parts">
          {[...layers].reverse().map((l) => <li key={l.part}><i style={{ background: PART[l.part].colour }} aria-hidden="true" /><b>{l.n}{language === "fr" ? "\u202f" : ""}%</b> {t(PART[l.part].name)}</li>)}
        </ul>
      </div>
      <p>{language === "fr" ? coffee.fr : coffee.en}</p>
      <p className="muted small">{t(coffee.iced ? "The usual recipe, without counting the ice. Every café has its own." : "The usual recipe. Every café has its own.")}</p>
    </section>
  );
}
