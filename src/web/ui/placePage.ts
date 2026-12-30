import { LOCATION_AWAY_ID, LOCATION_HOME_ID, LOCATION_WORK_ID, NOT_PLACES } from "@/constants/Data";
import { t } from "./i18n";

/** Home, Work and Away are check-in choices, not places: they have no page to open. */
export const hasPage = (id: number | string) => !NOT_PLACES.includes(Number(id));

/** `label`: what someone calls their "Away" ("Cinema"). */
type Place = { id: number | string; name: string; label?: string };

export const isAway = (p?: { id: number | string } | null) => !!p && Number(p.id) === LOCATION_AWAY_ID;

/** A place's name on its own. The ones that aren't places are in the reader's language. */
export const placeName = (p: Place) => {
  if (p.label) return p.label;
  const id = Number(p.id);
  return id === LOCATION_HOME_ID ? t("At home") : id === LOCATION_WORK_ID ? t("At work") : id === LOCATION_AWAY_ID ? t("Away") : p.name;
};

/** Those in a sentence, where a real place goes after "at": "at home". Null for a real place. */
export const notAPlace = (id: number | string) => {
  const n = Number(id);
  return n === LOCATION_HOME_ID ? t("at home") : n === LOCATION_WORK_ID ? t("at work") : n === LOCATION_AWAY_ID ? t("somewhere else") : null;
};
