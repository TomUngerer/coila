import { t } from "./i18n";

/** "Tom", "Tom et Léa", "Tom, Léa +3". */
export const names = (all: { name: string }[]) => (all.length === 2 ? [all[0].name, t("and"), all[1].name].join(" ") : all.slice(0, 2).map((x) => x.name).join(", ") + (all.length > 2 ? ` +${all.length - 2}` : ""));
