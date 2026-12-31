/** The lists a check-in step shows, and the search screens (a past visit, a group, a crawl) with them. */
import type { Asked } from "@/api/outings";
import useDrinkSearch from "@/api/searches/drinkSearch";
import useLocationSearch from "@/api/searches/locationSearch";
import type useUserSearch from "@/api/searches/userSearch";
import { useUserVisitCurrent } from "@/api/visits";
import { LOCATION_AWAY_ID, LOCATION_AWAY_NAME, LOCATION_HOME_ID, LOCATION_HOME_NAME, LOCATION_WORK_ID, LOCATION_WORK_NAME } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { toast } from "./toast";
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
import { usePlaceWords } from "./labels";
import { useDrinkRank } from "./mine";

/** `inStep`: the list is part of a check-in step, so the keyboard waits for a tap and "add it" can come back here. */
type InStep = { inStep?: boolean };
const add = (href: string, inStep?: boolean) => () => (inStep ? router.push(href) : router.replace(href));

/** Bars: the nearest first, with how far they are, then yours, then the rest. `exclude`: the one you're leaving. */
export function LocationPicker({ onPick, home = true, exclude, inStep }: InStep & { onPick: (l: { id: number; name: string }) => void; home?: boolean; exclude?: number }) {
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const { query, setQuery, searchResults, nearby, locating, been, suggestions, unlocated, locate, isLoading, error } = useLocationSearch({ exclude, labels: usePlaceWords() });
  const list = (items: any[]) => (
    <ul className="list list--cards">
      {items.map((l) => <li key={l.id}><LocationRow location={l} press onClick={() => onPick({ id: l.id, name: l.name })} /></li>)}
    </ul>
  );
  return (
    <>
      <SearchInput value={query} onChange={setQuery} placeholder={t("Café, address…")} autoFocus={!inStep} label={t("Search locations")} />
      {/* First: the café you're at is one of the nearest, not one of these. */}
      {!query && !isLoading && unlocated && navigator.geolocation ? (
        <PressButton className="slot locate" onClick={async () => { if (!(await locate())) toast(t("Allow location for Coilà in your phone's settings, then try again."), "error"); }}>
          <i className="fa-solid fa-location-crosshairs" aria-hidden="true" /> {t("Show the cafés near me")}
        </PressButton>
      ) : null}
      {home && !query ? (
        <div className="btn-row tiles">
          <PressButton className="tile" onClick={() => onPick({ id: LOCATION_HOME_ID, name: LOCATION_HOME_NAME })}>
            <i className="fa-solid fa-house" aria-hidden="true" />
            <span>{t("At home")}</span>
          </PressButton>
          <PressButton className="tile" onClick={() => onPick({ id: LOCATION_WORK_ID, name: LOCATION_WORK_NAME })}>
            <i className="fa-solid fa-briefcase" aria-hidden="true" />
            <span>{t("At work")}</span>
          </PressButton>
          <PressButton className="tile" onClick={() => onPick({ id: LOCATION_AWAY_ID, name: LOCATION_AWAY_NAME })}>
            <Icon name="shrug" />
            <span>{t("Away")}</span>
          </PressButton>
        </div>
      ) : null}
      {error ? <ErrorNotice error={error} /> : isLoading ? <SkeletonList /> : query ? (
        searchResults.length ? <Section title={getString("search.search_results")}>{list(searchResults)}</Section> : (
          <Empty title={getString("search.no_results")} action={canEdit && !inStep ? <button type="button" className="step-cancel" onClick={add("/places/new", inStep)}>{t("Add “%{q}”", { q: query })}</button> : undefined}>{t("Try another word: its street, a postcode, or what it has, like a terrace.")}</Empty>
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

/** Coffees: what you've had today, then all the others (the list is short), the ones you have most first. */
export function DrinkPicker({ onPick, inStep }: InStep & { onPick: (d: { id: any; name: string }) => void }) {
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const { rank, isLoading: rankLoading } = useDrinkRank();
  const { query, setQuery, searchResults, suggestions, isLoading: listLoading, error } = useDrinkSearch(40, rank);
  const isLoading = listLoading || rankLoading;
  // What you've had tonight comes first: the likeliest next one.
  const { userId } = useAuth();
  const { data: visit } = useUserVisitCurrent(userId);
  const tonight = [...new Map(((visit as any)?.drinks ?? []).slice().reverse().map((d: any) => [String(d.drink_id), { id: d.drink_id, name: d.name, type: d.type }])).values()] as any[];
  const tonightIds = new Set(tonight.map((d) => String(d.id)));
  const others = suggestions.filter((d) => !tonightIds.has(String(d.id)));
  // By kind, in the seed's order; within one, those you have most first.
  const kinds = [...others.reduce((m, d: any) => m.set(d.type?.id ?? 0, [...(m.get(d.type?.id ?? 0) ?? []), d]), new Map<number, any[]>())].sort(([a], [b]) => (a || 99) - (b || 99));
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
          {kinds.length ? kinds.map(([id, all]) => <Section key={id} title={all[0].type?.name ?? t("Other coffees")}>{list(all)}</Section>) : tonight.length ? null : <Empty title={getString("search.drinks.no_drinks_available")} />}
        </>
      )}
    </>
  );
}

/** People: who's picked, then your buddies; anyone else by name. `children` sits under who's picked (the step's groups). */
/** `asked`: the people you've invited out, first in your friends, those on the way before the others. */
export function UserPicker({ search: s, inStep, asked = [], children }: InStep & { search: ReturnType<typeof useUserSearch>; asked?: Asked[]; children?: ReactNode }) {
  const { getString } = useStrings();
  const been = (u: any) => asked.find((x) => x.id === u.user_id && !x.no);
  const rank = (u: any) => { const b = been(u); return b ? (b.going || b.there ? 0 : 1) : 2; };
  const tag = (u: any) => { const b = been(u); return b ? <span className="asked-tag" data-going={b.going || b.there || undefined}>{t(b.there ? "already there" : b.going ? "on the way" : "no answer yet")}</span> : undefined; };
  const list = (title: string, people: any[]) => people.length ? (
    <Section title={title}>
      <ul className="list list--cards">
        {people.map((u) => <li key={u.user_id}><UserRow user={u} named follow={false} press onClick={() => s.handleAddUserId(u.user_id)} end={tag(u)} /></li>)}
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
                <UserRow user={u} named follow={false} press onClick={() => s.handleRemoveUserId(u.user_id)} end={<span className="icon-btn" role="img" aria-label={t("Remove %{name}", { name: u.f_name || u.username })}><i className="fa-solid fa-xmark" aria-hidden="true" /></span>} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {s.query.trim() ? null : children}
      {s.error ? <ErrorNotice error={s.error} /> : s.isLoading ? <SkeletonList /> : s.query.trim() ? (
        (s.searchResults.length ? <>{list(getString("search.search_results"), s.searchResults)}{s.searchResults.some((u: any) => !u.isFriends) ? <p className="step-note">{t("Someone who isn't your friend is told you added them, and can see that visit.")}</p> : null}</> : null) ?? (s.looking ? <SkeletonList rows={2} /> : <Empty title={getString("search.no_results")} />)
      ) : s.buddies.length ? list(t("Your friends"), [...s.buddies].sort((a: any, b: any) => rank(a) - rank(b))) : s.selectedUsers.length ? null : <Empty title={t("No one to add yet")}>{t("Your friends show up here. Someone else is with you? Search for their name.")}</Empty>}
    </>
  );
}
