/** The lists a check-in step shows, and the search screens (a past visit, a group, a crawl) with them. */
import StackList from "./StackList";
import useDrinkSearch from "@/api/searches/drinkSearch";
import useLocationSearch from "@/api/searches/locationSearch";
import type useUserSearch from "@/api/searches/userSearch";
import { useUserVisitCurrent } from "@/api/visits";
import { LOCATION_AWAY_ID, LOCATION_AWAY_NAME, LOCATION_HOME_ID, LOCATION_HOME_NAME } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import type { ReactNode } from "react";
import { router } from "../router";
import BigButton from "./BigButton";
import Icon from "./Icon";
import PressButton from "./PressButton";
import { SearchInput } from "./Field";
import { DrinkRow, LocationRow, UserRow } from "./rows";
import { Empty, ErrorNotice, Section, SkeletonList } from "./State";
import { t } from "./i18n";
import { useCanEdit } from "./editing";
import { useDrinkRank } from "./mine";

/** `inStep`: the list is part of a check-in step, so the keyboard waits for a tap and "add it" can come back here. */
type InStep = { inStep?: boolean };
const add = (href: string, inStep?: boolean) => () => (inStep ? router.push(href) : router.replace(href));

/** Bars: the nearest first, with how far they are, then yours, then the rest. `exclude`: the one you're leaving. */
export function LocationPicker({ onPick, home = true, exclude, inStep }: InStep & { onPick: (l: { id: number; name: string }) => void; home?: boolean; exclude?: number }) {
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const { query, setQuery, searchResults, nearby, locating, been, suggestions, isLoading, error } = useLocationSearch({ exclude });
  const list = (items: any[]) => (
    <ul className="list list--cards">
      {items.map((l) => <li key={l.id}><LocationRow location={l} press onClick={() => onPick({ id: l.id, name: l.name })} /></li>)}
    </ul>
  );
  return (
    <>
      <SearchInput value={query} onChange={setQuery} placeholder={t("Café, address…")} autoFocus={!inStep} label={t("Search locations")} />
      {home && !query ? (
        <div className="btn-row">
          <PressButton className="tile" onClick={() => onPick({ id: LOCATION_HOME_ID, name: LOCATION_HOME_NAME })}>
            <i className="fa-solid fa-house" aria-hidden="true" />
            <span><span>{t("At home")}</span> <span className="small muted">{t("or at a shop")}</span></span>
          </PressButton>
          <PressButton className="tile" onClick={() => onPick({ id: LOCATION_AWAY_ID, name: LOCATION_AWAY_NAME })}>
            <Icon name="shrug" />
            <span><span>{t("Away")}</span> <span className="small muted">{t("cinema, food…")}</span></span>
          </PressButton>
        </div>
      ) : null}
      {error ? <ErrorNotice error={error} /> : isLoading ? <SkeletonList /> : query ? (
        searchResults.length ? <Section title={getString("search.search_results")}>{list(searchResults)}</Section> : (
          <Empty title={getString("search.no_results")} action={canEdit ? <BigButton onClick={add("/places/new", inStep)}>{t("Add “%{q}”", { q: query })}</BigButton> : undefined} />
        )
      ) : (
        <>
          {/* Its place is kept while the phone finds you, so no row moves under your thumb. */}
          {locating || nearby.length ? <Section title={getString("search.locations.nearby")}>{locating ? <SkeletonList rows={5} /> : list(nearby)}</Section> : null}
          {been.length ? <Section title={t("Places you've been")}>{list(been)}</Section> : null}
          {suggestions.length ? <Section title={getString("search.locations.suggestions")}>{list(suggestions)}</Section> : null}
          {!locating && !nearby.length && !been.length && !suggestions.length ? <Empty title={getString("search.locations.no_locations_available")} /> : null}
        </>
      )}
    </>
  );
}

/** Coffees: what you've had today, what this café serves, then all the others (the list is short). Ones you like lead, then ones you've had. */
export function DrinkPicker({ location, onPick, inStep }: InStep & { location?: { id: any; name?: string } | null; onPick: (d: { id: any; name: string }) => void }) {
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const { rank, isLoading: rankLoading } = useDrinkRank();
  const { query, setQuery, searchResults, local, suggestions, isLoading: listLoading, error } = useDrinkSearch(location?.id, 40, rank);
  const isLoading = listLoading || rankLoading;
  // What you've had tonight comes first: the likeliest next one.
  const { userId } = useAuth();
  const { data: visit } = useUserVisitCurrent(userId);
  const tonight = [...new Map(((visit as any)?.drinks ?? []).slice().reverse().map((d: any) => [String(d.drink_id), { id: d.drink_id, name: d.name, type: d.type }])).values()] as any[];
  const tonightIds = new Set(tonight.map((d) => String(d.id)));
  const notTonight = (xs: any[]) => xs.filter((d) => !tonightIds.has(String(d.id)));
  const here = new Set(local.map((d) => String(d.id)));
  const others = notTonight(suggestions).filter((d) => !here.has(String(d.id)));
  const list = (items: any[]) => (
    <ul className="list list--cards">
      {items.filter((d, i) => items.findIndex((x) => x.id === d.id) === i).map((d) => <li key={d.id}><DrinkRow drink={d} press onClick={() => onPick({ id: d.id, name: d.name })} /></li>)}
    </ul>
  );
  return (
    <>
      <SearchInput value={query} onChange={setQuery} placeholder={t("Flat white, iced, decaf…")} autoFocus={!inStep} label={t("Search coffees")} />
      {error ? <ErrorNotice error={error} /> : isLoading ? <SkeletonList /> : query ? (
        searchResults.length ? <Section title={getString("search.search_results")}>{list(searchResults)}</Section> : (
          <Empty title={getString("search.no_results")} action={canEdit ? <BigButton onClick={add("/drinks/new", inStep)}>{t("Add “%{q}”", { q: query })}</BigButton> : undefined} />
        )
      ) : (
        <>
          {tonight.length ? <Section title={t("Here today")}>{list(tonight)}</Section> : null}
          {notTonight(local).length ? <Section title={t("Served at %{bar}", { bar: location?.name ?? "" })}>
            <StackList items={[...new Map(notTonight(local).map((d) => [d.id, d])).values()]} max={3} row={(d) => <DrinkRow drink={d} press onClick={() => onPick({ id: d.id, name: d.name })} />} />
          </Section> : null}
          {others.length ? <Section title={getString("search.drinks.suggested_drinks")}>{list(others)}</Section> : tonight.length || local.length ? null : <Empty title={getString("search.drinks.no_drinks_available")} />}
        </>
      )}
    </>
  );
}

/** People: who's picked, then your buddies, then others. `children` sits under who's picked (the step's groups). */
export function UserPicker({ search: s, inStep, children }: InStep & { search: ReturnType<typeof useUserSearch>; children?: ReactNode }) {
  const { getString } = useStrings();
  const list = (title: string, people: any[]) => people.length ? (
    <Section title={title}>
      <ul className="list list--cards">
        {people.map((u) => <li key={u.user_id}><UserRow user={u} follow={false} press onClick={() => s.handleAddUserId(u.user_id)} /></li>)}
      </ul>
    </Section>
  ) : null;
  return (
    <>
      <SearchInput value={s.query} onChange={s.setQuery} placeholder={t("Name or username")} autoFocus={!inStep} label={t("Search people")} />
      {s.selectedUsers.length ? (
        <Section title={getString("search.users.selected")}>
          <ul className="list list--cards list--picked">
            {s.selectedUsers.map((u: any) => (
              <li key={u.user_id}>
                {/* The whole row takes them off, not only its cross. */}
                <UserRow user={u} follow={false} press onClick={() => s.handleRemoveUserId(u.user_id)} end={<span className="icon-btn" role="img" aria-label={t("Remove %{name}", { name: u.username })}><i className="fa-solid fa-xmark" aria-hidden="true" /></span>} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {s.query.trim() ? null : children}
      {s.error ? <ErrorNotice error={s.error} /> : s.isLoading ? <SkeletonList /> : s.query.trim() ? (
        list(getString("search.search_results"), s.searchResults) ?? <Empty title={getString("search.no_results")} />
      ) : s.buddies.length || s.suggestions.length ? (
        <>
          {list(t("Your mates"), s.buddies)}
          {list(s.buddies.length ? t("Other people") : getString("search.users.suggestions"), s.suggestions)}
        </>
      ) : s.selectedUsers.length ? null : <Empty title={t("No one to add yet")}>{t("Add people as mates from Explore and they'll show up here.")}</Empty>}
    </>
  );
}
