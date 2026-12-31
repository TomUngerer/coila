import { nextRoast, type CapColour } from "../../../convex/lib/caps";
import { beanSvg } from "./bean";
import { nf, t } from "./i18n";
import { afterToast, toast } from "./toast";

const NAME: Record<CapColour, string> = { green: "Green bean", blonde: "Blonde roast", medium: "Medium roast", dark: "Dark roast", gold: "Golden bean" };
export const beanName = (colour: CapColour) => t(NAME[colour]);

export const visitsOf = (n: number) => t(n === 1 ? "%{n} visit" : "%{n} visits", { n: nf(n) });

/** What it takes to roast it some more: "2 more visits: medium roast". */
export function beanNext({ colour, visits }: { colour: CapColour; visits: number }) {
  const next = nextRoast(visits);
  return next ? t(next.more === 1 ? "%{n} more visit: %{roast}" : "%{n} more visits: %{roast}", { n: next.more, roast: beanName(next.colour).toLowerCase() }) : t("You're a regular");
}

type Won = { colour: CapColour; name: string };

/** A check-in's bean waits for the first coffee of that visit: shown at once, it hid the buttons of the next steps. */
let kept: { visit: string; bean: Won } | null = null;
export function keepBean(visit: string, bean?: Won | null) {
  if (bean) kept = { visit: String(visit), bean };
}
/** A coffee was logged on that visit: its bean, once the "Logged" message is gone. Undoing the coffee keeps it for the next one. */
export function sayKeptBean(visit: string) {
  if (kept?.visit !== String(visit)) return;
  afterToast(() => { sayBean(kept?.bean); kept = null; });
}

/** A visit that earned a bean, or roasted one some more (insertVisit), says so. */
export function sayBean(bean?: Won | null) {
  if (bean) toast(bean.name, "success", { label: bean.colour === "green" ? t("A new coffee bean!") : beanName(bean.colour), icon: beanSvg(bean.colour, 40), ms: 3500 });
}
