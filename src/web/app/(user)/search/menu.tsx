import { useEditorsOnly } from "../../../ui/editing";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDrinkListByLocation } from "@/api/drinks/drinks_by_location";
import { useAddToMenu } from "@/api/menus";
import useDrinkSearch from "@/api/searches/drinkSearch";
import useStrings from "@/constants/strings";
import { useEffect } from "react";
import { router, useLocalSearchParams } from "../../../router";
import BigButton from "../../../ui/BigButton";
import { friendlyError } from "../../../ui/errors";
import { SearchInput } from "../../../ui/Field";
import Icon from "../../../ui/Icon";
import { useDrinkRank } from "../../../ui/mine";
import { DrinkRow } from "../../../ui/rows";
import { Empty, ErrorNotice, Section, SkeletonList } from "../../../ui/State";
import { toast } from "../../../ui/toast";
import { t } from "../../../ui/i18n";

type Picked = { id: number; name: string };

/** What a bar serves: tick as many drinks as you can see on its taps, without logging any. */
export default function SearchMenu() {
  useEditorsOnly();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const place = Number(useLocalSearchParams<{ place?: string }>().place);
  const { rank } = useDrinkRank();
  const { data: here = [] } = useDrinkListByLocation(place);
  const { query, setQuery, searchResults, suggestions, isLoading, error } = useDrinkSearch(place, 20, rank);
  const { data: picked = [] } = useQuery<Picked[]>({ queryKey: ["selected", "menu"], queryFn: () => [], staleTime: Infinity, enabled: false, initialData: [] });
  const set = (x: Picked[]) => queryClient.setQueryData(["selected", "menu"], x);
  // One that wasn't in the list, just made on the "new drink" form.
  const { data: made } = useQuery<any>({ queryKey: ["selected", "drink"], queryFn: () => null, staleTime: Infinity, enabled: false, initialData: null });
  useEffect(() => {
    if (!made?.id) return;
    set([...picked.filter((d) => d.id !== made.id), { id: made.id, name: made.name }]);
    queryClient.setQueryData(["selected", "drink"], null);
    setQuery("");
  }, [made?.id]);
  const add = useAddToMenu();

  const served = new Set(here.map((d) => String(d.id)));
  const chosen = new Set(picked.map((d) => String(d.id)));
  const list = (items: any[]) => (
    <ul className="list list--cards">
      {items.map((d) => {
        const there = served.has(String(d.id));
        return <li key={d.id}><DrinkRow drink={d} note={there ? t("Already on the list") : undefined} press={!there} onClick={there ? undefined : () => { set([...picked, { id: d.id, name: d.name }]); setQuery(""); }} /></li>;
      })}
    </ul>
  );
  const save = async () => {
    try {
      await add.mutateAsync({ place, drinks: picked.map((d) => d.id) });
      set([]);
      toast(picked.length === 1 ? t("%{name} added", { name: picked[0].name }) : t("%{n} coffees added", { n: picked.length }));
      router.back();
    } catch (e) {
      toast(friendlyError(e, t("Couldn't save. Try again.")), "error");
    }
  };
  const others = suggestions.filter((d) => !chosen.has(String(d.id)));
  const found = searchResults.filter((d) => !chosen.has(String(d.id)));
  return (
    <div className="page flow picker">
      <SearchInput value={query} onChange={setQuery} placeholder={t("Flat white, iced, decaf…")} label={t("Search coffees")} />
      {picked.length ? (
        <Section title={t("Ready to add")}>
          <ul className="list list--cards list--picked">
            {picked.map((d) => (
              <li key={d.id}>
                <button type="button" className="item" onClick={() => set(picked.filter((x) => x.id !== d.id))}>
                  <span className="item-body"><span className="item-title">{d.name}</span></span>
                  <span className="icon-btn" role="img" aria-label={t("Remove %{name}", { name: d.name })}><Icon name="xmark" /></span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {error ? <ErrorNotice error={error} /> : isLoading ? <SkeletonList /> : query.trim() ? (
        found.length ? <Section title={getString("search.search_results")}>{list(found)}</Section> : searchResults.length ? null : (
          <Empty title={getString("search.no_results")} action={<BigButton onClick={() => router.push("/drinks/new")}>{t("Add “%{q}”", { q: query })}</BigButton>} />
        )
      ) : others.length ? <Section title={getString("search.drinks.suggested_drinks")}>{list(others)}</Section> : null}
      {picked.length ? (
        <div className="flow-foot step-foot">
          <BigButton loading={add.isPending} onClick={save}>{picked.length === 1 ? t("Add to the list") : t("Add %{n} coffees", { n: picked.length })}</BigButton>
        </div>
      ) : null}
    </div>
  );
}
