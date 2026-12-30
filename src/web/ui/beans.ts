import { nextRoast, type CapColour } from "../../../convex/lib/caps";
import { beanSvg } from "./bean";
import { nf, t } from "./i18n";
import { toast } from "./toast";

const NAME: Record<CapColour, string> = { green: "Green bean", blonde: "Blonde roast", medium: "Medium roast", dark: "Dark roast", gold: "Golden bean" };
export const beanName = (colour: CapColour) => t(NAME[colour]);

export const visitsOf = (n: number) => t(n === 1 ? "%{n} visit" : "%{n} visits", { n: nf(n) });

/** What it takes to roast it some more: "2 more visits: medium roast". */
export function beanNext({ colour, visits }: { colour: CapColour; visits: number }) {
  if (colour === "gold") return t("Thanks for improving its page");
  const next = nextRoast(visits);
  return next ? t(next.more === 1 ? "%{n} more visit: %{roast}" : "%{n} more visits: %{roast}", { n: next.more, roast: beanName(next.colour).toLowerCase() }) : t("You're a regular");
}

/** A check-in that earned a bean, or roasted one some more (insertVisit), says so. */
export function sayBean(bean?: { colour: CapColour; name: string } | null) {
  if (bean) toast(bean.name, "success", { label: bean.colour === "green" ? t("A new coffee bean!") : beanName(bean.colour), icon: beanSvg(bean.colour, 40), ms: 3500 });
}
