import { useQueryClient } from "@tanstack/react-query";
import useStrings from "@/constants/strings";

/**
 * What the lists already say about a place, a drink or a person, so its page opens with its name on it and only the rest loads.
 * For showing, not for filling in a form: a place from a list has no wifi, website, Instagram or phone.
 */
function useListed(keys: unknown[][], is: (x: any) => boolean): any {
  const client = useQueryClient();
  for (const key of keys) {
    const list = client.getQueryData(key);
    const found = Array.isArray(list) ? list.find(is) : undefined;
    if (found) return found;
  }
}
export function useListedPlace(num: number) {
  const { language } = useStrings();
  return useListed([["locations", language]], (l) => Number(l.id) === num);
}
export function useListedDrink(num: number) {
  const { language } = useStrings();
  return useListed([["drinks", language]], (d) => Number(d.id) === num);
}
/** From a search, your mates, or the names under a visit: rows are people, or hold one. */
export function useListedUser(username?: string): any {
  const client = useQueryClient();
  for (const key of ["people-found", "people-named", "friends", "followers"]) {
    for (const [, list] of client.getQueriesData({ queryKey: [key] })) {
      const row = Array.isArray(list) ? list.find((x: any) => (x.user ?? x).username === username?.toLowerCase()) : undefined;
      if (row) return row.user ?? row;
    }
  }
}
