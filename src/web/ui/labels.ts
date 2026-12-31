import { useCallback, useMemo } from "react";
import { usePlaceAttributes } from "@/api/attributes/attributes";
import { normalizeString } from "@/helpers/normalizeString";
import { t } from "./i18n";

/** Other ways to say a coffee's label (names as stored). */
const ALSO: Record<string, string> = {
  Decaf: "decafeine sans cafeine",
  "No milk": "sans lait noir black vegan",
  Chocolate: "chocolat choco cacao",
};

/** The words to find a label by: its name, in both languages, and the others people use. */
export const labelWords = (name: string) => `${name} ${t(name)} ${ALSO[name] ?? ""}`.split(/\s+/).map(normalizeString).filter(Boolean);

/** Those with all of these labels. */
export const withLabels = <T extends { attributes?: number[] | null }>(list: T[], ids: number[]) =>
  (ids.length ? list.filter((x) => ids.every((id) => x.attributes?.includes(id))) : list);

/** The ticked ones, as the address keeps them: "1,6". */
export const labelIds = (has: string | undefined) => (has ?? "").split(",").map(Number).filter((n) => n > 0);

/** The words for what a place has, to search it by: "terrasse", "wifi". */
export function usePlaceWords() {
  const { data } = usePlaceAttributes();
  const words = useMemo(() => new Map((data ?? []).map((a) => [a.id, labelWords(a.name)])), [data]);
  return useCallback((l: { attributes?: number[] | null }) => (l.attributes ?? []).flatMap((id) => words.get(id) ?? []), [words]);
}
