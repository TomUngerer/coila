import { COFFEES } from "@/constants/coffees";
import { currentLang } from "./i18n";

/** What sets a coffee apart from the others, in a few words. Nothing for one that members added. */
export const inShort = (name?: string) => COFFEES[name ?? ""]?.short[currentLang() === "fr" ? 1 : 0];
