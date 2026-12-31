import type { ReactElement } from "react";
import { useMemo, useState } from "react";
import { useDrinkList } from "@/api/drinks";
import { useDrinkAttributes, usePlaceAttributes } from "@/api/attributes/attributes";
import { coffeeWords } from "@/helpers/coffeeWords";
import { useLocationList } from "@/api/locations";
import { NOT_PLACES } from "@/constants/Data";
import { useFindPeople, useNamed } from "@/api/users";
import { normalizeString } from "@/helpers/normalizeString";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { router, useLocalSearchParams } from "../../../router";
import { SearchInput, Segmented } from "../../../ui/Field";
import { DrinkRow, LocationRow, UserRow } from "../../../ui/rows";
import { SkMap, SkPane } from "../../../ui/Skeleton";
import { Empty, ErrorNotice, Section, SkeletonList } from "../../../ui/State";
import BigButton from "../../../ui/BigButton";
import { ButtonLink } from "../../../ui/Button";
import PressButton from "../../../ui/PressButton";
import { useComputer } from "../../../ui/computer";
import { useAboveKeyboard } from "../../../ui/aboveKeyboard";
import { nearMiss } from "@/api/searches/drinkSearch";
import { bestPlaces, placeScore } from "@/helpers/searchWords";
import { openNow } from "../../../ui/openNow";
import { t } from "../../../ui/i18n";
import { toast } from "../../../ui/toast";
import { useUserVisitCurrent } from "@/api/visits";
import { useAwayOnScroll, useMoreRows } from "../../../ui/scrolling";
import { labelIds, labelWords, usePlaceWords, withLabels } from "../../../ui/labels";
import LabelFilter, { type Labels } from "../../../ui/LabelFilter";
import MineChips from "../../../ui/MineChips";
import TypeChips from "../../../ui/TypeChips";
import { isMine, useMine, type Mine } from "../../../ui/mine";
import ExploreMap, { PlaceChips } from "../../../ui/ExploreMap";
import { useCanEdit } from "../../../ui/editing";
import { useCoordinates } from "@/api/geolocalisation/coords";
import { useBuddies } from "@/api/friends";

/** Straight-line metres between two points. */
function metres(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(r(b.latitude - a.latitude) / 2) ** 2 + Math.cos(r(a.latitude)) * Math.cos(r(b.latitude)) * Math.sin(r(b.longitude - a.longitude) / 2) ** 2;
  return 6371e3 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

type Tab = "drinks" | "locations" | "users";
/** The tabs' names in the address. */
const ADDRESS: Record<Tab, string> = { drinks: "drinks", locations: "places", users: "people" };
const KEY = "@recent_items";
/** Map or list, as last chosen on this phone. The map until then. (Was "@places_view" when the list came first.) */
const VIEW_KEY = "@places_view_2";
function savedView() {
  try { return localStorage.getItem(VIEW_KEY) ?? "map"; } catch { return "map"; }
}
const MAX_RECENT = 5;

type Recent = Record<Tab, any[]>;
const idOf = (tab: Tab, x: any) => String(tab === "users" ? x.user_id : x.id);
function loadRecent(): Recent {
  try {
    return { drinks: [], locations: [], users: [], ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { drinks: [], locations: [], users: [] };
  }
}

/** Explore: search drinks, places and people; what you opened lately first. */
export default function Explore() {
  const { getString } = useStrings();
  const { tab: tabParam, view = savedView(), q: asked } = useLocalSearchParams<{ tab?: string; view?: string; q?: string }>();
  const tab: Tab = tabParam === "drinks" ? "drinks" : tabParam === "people" ? "users" : "locations";
  // It can be opened with a search already made (`q`), until it's changed.
  const [query, setText] = useState(asked ?? "");
  const setQuery = (x: string) => {
    setText(x);
    if (asked) router.replace({ pathname: "/explore", params: { tab: ADDRESS[tab] } });
  };
  const [recent, setRecent] = useState<Recent>(loadRecent);
  const searchBox = useAboveKeyboard();
  const away = useAwayOnScroll<HTMLDivElement>();
  // Places open as a map, or as whichever of map and list was last chosen; a computer has no map.
  const map = !useComputer() && tab === "locations" && view === "map";

  const open = (kind: Tab, item: any, href: string) => {
    const next = { ...recent, [kind]: [item, ...recent[kind].filter((x) => idOf(kind, x) !== idOf(kind, item))].slice(0, MAX_RECENT) };
    setRecent(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    router.push(href);
  };
  const clearRecent = () => {
    const before = recent;
    const next = { ...recent, [tab]: [] };
    setRecent(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    toast(t("List cleared"), "success", {
      action: { label: t("Undo"), run: () => { setRecent(before); localStorage.setItem(KEY, JSON.stringify(before)); } },
    });
  };

  return (
    <>
      {/* Over the map, the bar fades out into it (from the middle of the tabs down). */}
      <div ref={away} className="page page--wide explore picker slab" data-tab={tab} data-over-map={map && !query.trim() ? "true" : undefined}>
        <h1 className="sr-only">{getString(tab === "drinks" ? "explore.drinks" : tab === "users" ? "explore.users" : "explore.locations")}</h1>
        {/* Not in the bar: that slides away, and would take the box along. */}
        <div className="explore-search" ref={searchBox}>
          <SearchInput value={query} onChange={setQuery} placeholder={t(tab === "users" ? "Name or username" : tab === "locations" ? "Café, address, type…" : "Flat white, iced, decaf…")} label={t(tab === "users" ? "Search people" : tab === "locations" ? "Search locations" : "Search coffees")} />
        </div>
        <div className="explore-bar">
          <Segmented<Tab>
            label={t("What to explore")}
            value={tab}
            onChange={(k) => router.replace({ pathname: "/explore", params: { tab: ADDRESS[k] } })}
            options={[
              { value: "locations", label: getString("explore.locations") },
              { value: "drinks", label: getString("explore.drinks") },
              { value: "users", label: getString("explore.users") },
            ]}
          />
        </div>
        {tab === "drinks" ? <Drinks query={query} recent={recent.drinks} open={(d) => open("drinks", d, `/drinks/${d.id}`)} clear={clearRecent} /> : null}
        {tab === "locations" ? <Locations query={query} recent={recent.locations} open={(l) => open("locations", l, `/places/${l.id}`)} clear={clearRecent} /> : null}
        {tab === "users" ? <Users query={query} recent={recent.users} open={(u) => open("users", u, `/@${u.username}`)} clear={clearRecent} /> : null}
      </div>
    </>
  );
}

/** How many of these you've liked, turned down or done. */
const tally = (list: any[], ids: Record<Mine, Set<number>>) => {
  const n = (m: Mine) => list.filter((x) => ids[m].has(Number(x.id))).length;
  return { liked: n("liked"), not: n("not"), done: n("done") };
};

/** "Terrace, Food": the ticked labels, to head the list. */
const names = (all: { id: number; name: string }[], ids: number[]) => all.filter((a) => ids.includes(a.id)).map((a) => t(a.name)).join(", ");

type PaneProps = { query: string; recent: any[]; open: (x: any) => void; clear: () => void };

/** The shared shape of the three panes: results when searching; recent + suggested otherwise. */
function Pane({ query, recent, all, matches, row, isPending, error, recentTitle, suggestedTitle, clear, idKey = "id", newHref, rank, order, kind, list: listKey, browse, hint }: PaneProps & {
  all: any[] | undefined; matches: (x: any, q: string) => boolean; row: (x: any) => ReactElement; isPending: boolean; error: unknown;
  recentTitle: string; suggestedTitle: string; idKey?: string; newHref?: string;
  /** Puts the list in suggestion order; without it the section is honestly "everything". */
  rank?: (list: any[]) => any[];
  /** Narrows or orders the results of this search. */
  order?: (results: any[], q: string) => any[];
  /** The heading each one goes under, instead of `suggestedTitle` for all. */
  kind?: (x: any) => string;
  /** Names what is listed (its filters too), for how far it had been scrolled. */
  list: string;
  /** What shows before searching, when that isn't all of them. */
  browse?: any[];
  /** What to try when nothing is found. */
  hint?: string;
}) {
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const list = all ?? [];
  // Recent items that still exist, as they are now
  const byId = useMemo(() => new Map(list.map((x) => [String(x[idKey]), x])), [list, idKey]);
  const recentNow = recent.map((r) => byId.get(String(r[idKey]))).filter(Boolean);
  const recentIds = new Set(recentNow.map((x: any) => String(x[idKey])));
  const results = useMemo(() => {
    const q = normalizeString(query.trim());
    if (!q) return [];
    const found = list.filter((x) => matches(x, q));
    return order ? order(found, q) : found;
  }, [list, query, matches]);
  const rest = (rank ? rank(browse ?? list) : browse ?? list).filter((x) => !recentIds.has(String(x[idKey])));
  const kinds = kind ? [...new Set(rest.map(kind))] : [];
  const others = kind ? kinds.flatMap((k) => rest.filter((x) => kind(x) === k)) : rest;
  const searching = !!query.trim();
  const long = searching ? results : others;
  const { n, end, more } = useMoreRows(searching ? `${listKey} “${query.trim()}”` : listKey, long.length);
  const tail = more ? <div ref={end} aria-hidden="true" /> : null;
  const grid = (items: any[]) => <ul className="list list--cards list--panel grid grid--2 grid--3">{items.map((x) => <li key={String(x[idKey])}>{row(x)}</li>)}</ul>;

  if (error) return <ErrorNotice error={error} />;
  if (isPending) return <SkeletonList rows={7} />;
  if (searching) {
    // Adding one comes last, and small: what's looked for is usually here under another word.
    const addIt = newHref && canEdit ? <button type="button" className="step-cancel" onClick={() => router.push(newHref)}>{t("Add “%{q}”", { q: query.trim() })}</button> : null;
    return results.length ? <><Section title={getString("explore.search_results")}>{grid(results.slice(0, n))}{tail}</Section>{!more && addIt ? <p className="step-note">{addIt}</p> : null}</> : (
      <Empty title={getString("explore.no_results")} action={addIt ?? undefined}>{hint}</Empty>
    );
  }
  return (
    <>
      {recentNow.length ? <Section title={recentTitle} link={<button type="button" className="section-link" onClick={clear}>{t("Clear")}</button>}>{grid(recentNow)}</Section> : null}
      {kind && others.length ? <>{kinds.map((k) => { const some = others.slice(0, n).filter((x) => kind(x) === k); return some.length ? <Section key={k} title={k}>{grid(some)}</Section> : null; })}{tail}</> : others.length ? <Section title={suggestedTitle}>{grid(others.slice(0, n))}{tail}</Section> : browse && recentNow.length ? null : <Empty title={t("Nothing here yet")} />}
    </>
  );
}

const TITLES: Record<Mine, string> = { liked: "Coffees you like", not: "Not for me", done: "Coffees you've had" };
const PLACE_TITLES: Record<Mine, string> = { liked: "Places you like", not: "Not for me", done: "Places you've been" };

function Drinks(p: PaneProps) {
  const { getString } = useStrings();
  const { userId } = useAuth();
  const { data, isPending, error } = useDrinkList();
  const { data: labels = [] } = useDrinkAttributes();
  const labelled = new Map(labels.map((a) => [a.id, labelWords(a.name)]));
  // "iced latte", "café sans lait": each word its own way, small ones left out, one of several without its s.
  const words = p.query.split(/\s+/).map(normalizeString).filter((w) => w.length > 2 || /\d/.test(w)).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
  const says = (d: any) => {
    const has = [d.name, d.type?.name, coffeeWords(d.name)].map((x) => normalizeString(x ?? ""));
    const starts = (d.attributes ?? []).flatMap((id: number) => labelled.get(id) ?? []);
    return words.length > 0 && words.every((w) => has.some((x) => x.includes(w)) || starts.some((x: string) => x.startsWith(w)));
  };
  const exact = (d: any, q: string) => says(d) || [d.name, d.type?.name].some((x) => normalizeString(x ?? "").includes(q));
  // The ones you've had, and the kind. In the address, so they're still there on the way back.
  const { mine: mineParam, type: typeParam, has: hasParam } = useLocalSearchParams<{ mine?: string; type?: string; has?: string }>();
  const has = useMemo(() => labelIds(hasParam), [hasParam]);
  const mine = isMine(mineParam) ? mineParam : null;
  // In the menu's order: espresso first, then as they were added.
  const all = useMemo(() => [...((data as any[]) ?? [])].sort((a, b) => a.id - b.id), [data]);
  // Black first, as they were added. By number: the names change with the language.
  const types = useMemo(() => [...new Map<number, string>(all.filter((d) => d.type).map((d) => [d.type.id, d.type.name]))].sort((a, b) => a[0] - b[0]).map(([id, name]): [string, string] => [String(id), name]), [all]);
  const type = types.some(([id]) => id === typeParam) ? typeParam! : null;
  const ids = useMine("drinks");
  const isType = (d: any) => !type || String(d.type?.id) === type;
  // Each filter counts what the other leaves.
  const total = useMemo(() => tally(all, ids), [all, ids]);
  const ticked = useMemo(() => withLabels(all, has), [all, has]);
  const yours = useMemo(() => tally(ticked.filter(isType), ids), [ticked, ids, type]);
  const marked = useMemo(() => (mine ? ticked.filter((d) => ids[mine].has(Number(d.id))) : ticked), [ticked, ids, mine]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const d of marked) if (d.type) c[d.type.id] = (c[d.type.id] ?? 0) + 1; return c; }, [marked]);
  const go = (m: Mine | null, ty: string | null, ticks = has) => router.replace({ pathname: "/explore", params: { tab: ADDRESS.drinks, ...(m ? { mine: m } : {}), ...(ty ? { type: ty } : {}), ...(ticks.length ? { has: ticks.join(",") } : {}) } });
  const searching = !!p.query.trim();
  if (isPending && !searching) return <SkPane tab="drinks" />;
  const filtered = searching ? null : mine;
  const heading = searching ? "" : names(labels, has);
  return (
    <>
    {!searching && !isPending ? (
      <div className="map-chips map-chips--static" role="group" aria-label={t("Filter coffees")}>
        <LabelFilter kind="drinks" options={labels} value={has} onChange={(x) => go(mine, type, x)} all={all} list={all.filter((d) => isType(d) && (!mine || ids[mine].has(Number(d.id))))} />
        <MineChips counts={yours} total={total} value={mine} onChange={(m) => go(m, type)} done={t("You've had it")} />
        <TypeChips types={types} value={type} onChange={(ty) => go(mine, ty)} counts={counts} />
      </div>
    ) : null}
    <Pane {...p} recent={filtered || heading ? [] : p.recent} all={searching ? all : marked.filter(isType)} list={`drinks ${searching ? "" : `${type ?? ""} ${mine ?? ""} ${has}`}`} isPending={isPending} error={error} newHref="/drinks/new?from=explore"
      recentTitle={getString("explore.recent_drinks")} suggestedTitle={filtered ? t(TITLES[filtered]) : heading || types.find(([id]) => id === type)?.[1] || t("All coffees")}
      matches={(d, q) => exact(d, q) || (q.length >= 4 && nearMiss(normalizeString(d.name), q))}
      order={(found, q) => {
        // The near misses are for a typo: only when nothing really matches.
        const real = found.filter((d) => exact(d, q));
        return real.length ? real : found;
      }}
      kind={type || filtered || heading ? undefined : (d) => d.type?.name ?? t("Other coffees")}
      row={(d) => <DrinkRow drink={d} press onClick={() => p.open(d)} />} />
    </>
  );
}

function Locations(p: PaneProps) {
  const { getString } = useStrings();
  const { data, isPending, error } = useLocationList();
  // Home, Work and Away are check-in choices, not places to explore.
  const real = (l: any) => !NOT_PLACES.includes(Number(l.id));
  // Nearest first, with how far each one is; neither when the phone doesn't say where it is.
  const { coords: found, isDefault, retry: locate } = useCoordinates();
  const coords = isDefault ? null : found;
  const places = useMemo(() => (data ?? []).filter(real).map((l: any) =>
    coords && l.latitude != null && l.longitude != null ? { ...l, distance: metres(coords as any, { latitude: Number(l.latitude), longitude: Number(l.longitude) }) } : l,
  ), [data, coords]);
  const near = places.some((l: any) => l.distance != null);
  // The places as a list, or on a phone as a map (`view=map`).
  const computer = useComputer();
  const { view = savedView(), type: typeParam, mine: mineParam, has: hasParam, open: openParam } = useLocalSearchParams<{ view?: string; type?: string; mine?: string; has?: string; open?: string }>();
  const open = openParam === "1";
  const has = useMemo(() => labelIds(hasParam), [hasParam]);
  const { data: amenities = [] } = usePlaceAttributes();
  const words = usePlaceWords();
  // The type filter is in the address, so switching between map and list keeps it.
  const type = typeParam || null;
  const mine = isMine(mineParam) ? mineParam : null;
  const ids = useMine("locations");
  const total = useMemo(() => tally(places, ids), [places, ids]);
  // Open right now, for those whose hours we know.
  const isOpen = (l: any) => !!l.hours && openNow(l.hours).open;
  // Each filter counts what the other leaves.
  const labelled = useMemo(() => withLabels(places, has), [places, has]);
  const ticked = useMemo(() => (open ? labelled.filter(isOpen) : labelled), [labelled, open]);
  const yours = useMemo(() => tally(type ? ticked.filter((l: any) => l.type?.name === type) : ticked, ids), [ticked, ids, type]);
  const shown = useMemo(() => (mine ? ticked.filter((l: any) => ids[mine].has(Number(l.id))) : ticked), [ticked, ids, mine]);
  const types = useMemo(() => [...new Set(places.map((l: any) => l.type?.name).filter(Boolean) as string[])].sort(), [places]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const l of shown as any[]) if (l.type?.name) c[l.type.name] = (c[l.type.name] ?? 0) + 1; return c; }, [shown]);
  const show = (v: "list" | "map") => {
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* blocked storage: it just isn't remembered */ }
    go({ view: v });
  };
  const go = (params: { view?: string; type?: string | null; mine?: Mine | null; has?: number[]; open?: boolean }) => {
    const next: Record<string, string> = { tab: ADDRESS.locations };
    const v = "view" in params ? params.view : view;
    const ty = "type" in params ? params.type : type;
    if (v) next.view = v;
    if (ty) next.type = ty;
    const mi = "mine" in params ? params.mine : mine;
    if (mi) next.mine = mi;
    const ha = params.has ?? has;
    if (ha.length) next.has = ha.join(",");
    if (params.open ?? open) next.open = "1";
    router.replace({ pathname: "/explore", params: next });
  };
  const onType = (ty: string | null) => go({ type: ty });
  const filter = { counts: yours, total, value: mine, onChange: (m: Mine | null) => go({ mine: m }), done: t("You've been here") };
  const labels: Labels = { kind: "places", options: amenities, value: has, onChange: (x) => go({ has: x }), all: places, list: places.filter((l: any) => (!type || l.type?.name === type) && (!mine || ids[mine].has(Number(l.id)))) };
  const now = { value: open, onChange: (on: boolean) => go({ open: on }), count: labelled.filter((l: any) => isOpen(l) && (!type || l.type?.name === type) && (!mine || ids[mine].has(Number(l.id)))).length };
  const me = coords && (coords as any).accuracy > 0 ? { latitude: Number((coords as any).latitude), longitude: Number((coords as any).longitude) } : null;
  if (!p.query.trim() && view === "map" && !computer) {
    if (isPending) return <SkMap only />;
    if (error) return <ErrorNotice error={error} />;
    return <ExploreMap open={now} labels={labels} types={types} places={shown} mine={filter} me={me} type={type} onType={onType} onList={() => show("list")} />;
  }
  if (isPending && !p.query.trim()) return <SkPane tab="places" />;
  const rank = near ? (list: any[]) => [...list].sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : undefined;
  return (
    <>
    {!p.query.trim() ? <PlaceChips open={now} labels={labels} mine={filter} types={types} counts={counts} type={type} onType={onType} switchTo="map" onSwitch={computer ? undefined : () => show("map")} /> : null}
    {isDefault && !p.query.trim() && navigator.geolocation ? (
      <PressButton className="slot locate" onClick={async () => { if (!(await locate())) toast(t("Allow location for Coilà in your phone's settings, then try again."), "error"); }}>
        <i className="fa-solid fa-location-crosshairs" aria-hidden="true" /> {t("Show the cafés near me")}
      </PressButton>
    ) : null}
    <Pane {...p} recent={(mine || has.length || open) && !p.query.trim() ? [] : p.recent.filter(real)} all={p.query.trim() ? places : type ? shown.filter((l: any) => l.type?.name === type) : shown} isPending={isPending} error={error} newHref="/places/new?from=explore" rank={rank} list={`places ${type ?? ""} ${mine ?? ""} ${has}`}
      recentTitle={getString("explore.recent_locations")} suggestedTitle={mine ? t(PLACE_TITLES[mine]) : names(amenities, has) || (open ? t("Open now") : near ? t("Near you") : t("All places"))}
      matches={(l) => placeScore(l, p.query, words(l)) > 0} order={(hits) => bestPlaces(hits, (l) => placeScore(l, p.query, words(l)))}
      hint={t("Try another word: its street, a postcode, or what it has, like a terrace.")}
      row={(l) => <LocationRow location={l} press onClick={() => p.open(l)} />} />
    </>
  );
}

function Users(p: PaneProps) {
  const { getString } = useStrings();
  const { userId } = useAuth();
  // Your friends. Anyone else only comes up when you look for them by name: nobody browses the members (people.ts, findPeople).
  const { buddies, isPending, error: listError } = useBuddies(userId);
  const { found, looking, error: findError } = useFindPeople(p.query);
  const recentIds = p.recent.map((u: any) => String(u.user_id));
  const { data: recent, isLoading: recentLoading } = useNamed(recentIds);
  const searching = !!p.query.trim();
  const yours = useMemo(() => buddies.map((b) => b.user), [buddies]);
  const all = useMemo(() => [...new Map([...yours, ...(searching ? found : recent ?? [])].filter((u) => u.user_id !== userId).map((u) => [u.user_id, u])).values()], [yours, found, recent, searching, userId]);
  const is = (u: any, q: string) => [u.username, `${u.f_name}${u.l_name}`, u.l_name].some((s) => normalizeString(s ?? "").includes(q.replace(/^@/, "")));
  const none = searching && !all.some((u) => is(u, normalizeString(p.query)));
  const loading = isPending || (searching ? looking && none : recentLoading);
  const error = listError ?? (none ? findError : null);
  if (loading && !searching) return <SkPane tab="people" />;
  if (!searching && !loading && !error && !yours.length && !p.recent.length) return <Empty title={t("Know someone here?")} action={<ButtonLink href="/invite" variant="light">{t("Invite friends")}</ButtonLink>}>{t("Search their name or username to add them.")}</Empty>;
  return (
    <Pane {...p} all={all} browse={yours} isPending={loading} error={error} idKey="user_id" list="people"
      recentTitle={getString("explore.recent_users")} suggestedTitle={t("Your friends")}
      matches={is}
      row={(u) => <UserRow user={u} photo={36} press="main" onClick={() => p.open(u)} />} />
  );
}
