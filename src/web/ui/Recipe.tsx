import { COFFEES, PART } from "@/constants/coffees";
import useStrings from "@/constants/strings";
import CoffeeArt from "./CoffeeArt";
import { t } from "./i18n";

/** What's in a coffee, as layers in its cup, and a few words about it. Nothing for one that members added. */
export default function Recipe({ name }: { name: string }) {
  const { language } = useStrings();
  const coffee = COFFEES[name];
  if (!coffee) return null;
  return (
    <section className="recipe" aria-label={t("What's in it")}>
      <div className="recipe-top">
        <span className="recipe-cup" data-iced={coffee.iced || undefined} aria-hidden="true">
          <CoffeeArt coffee={coffee} shade ink="#1f1f1f" />
        </span>
        {/* In the order they're seen: the top of the cup first. */}
        <ul className="recipe-parts">
          {[...coffee.parts].reverse().map(([part, n]) => <li key={part}><i style={{ background: PART[part].colour }} aria-hidden="true" /><b>{n}{language === "fr" ? "\u202f" : ""}%</b> {t(PART[part].name)}</li>)}
        </ul>
      </div>
      <p>{language === "fr" ? coffee.fr : coffee.en}</p>
      <p className="muted small">{t(coffee.iced ? "The usual recipe, without counting the ice. Every café has its own." : "The usual recipe. Every café has its own.")}</p>
    </section>
  );
}
