import type { ReactElement } from "react";
import { useMemo, useState } from "react";
import { useDrinkList } from "@/api/drinks";
import { useDrinkAttributes, usePlaceAttributes } from "@/api/attributes/attributes";
import { coffeeWords } from "@/helpers/coffeeWords";
import { useLocationList } from "@/api/locations";
import { LOCATION_AWAY_ID, LOCATION_HOME_ID } from "@/constants/Data";
import { useUserList } from "@/api/users";
import { normalizeString } from "@/helpers/normalizeString";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { router, useLocalSearchParams } from "../../../router";
import { SearchInput, Segmented } from "../../../ui/Field";
import { DrinkRow, LocationRow, UserRow } from "../../../ui/rows";
import { SkMap } from "../../../ui/Skeleton";
import { Empty, ErrorNotice, Section, SkeletonList } from "../../../ui/State";
import BigButton from "../../../ui/BigButton";
import { useComputer } from "../../../ui/computer";
import { useAboveKeyboard } from "../../../ui/aboveKeyboard";
import { nearMiss } from "@/api/searches/drinkSearch";
import { t } from "../../../ui/i18n";
import { toast } from "../../../ui/toast";
import { useUserVisitCurrent } from "@/api/visits";
import { useAwayOnScroll, useMoreRows } from "../../../ui/scrolling";
import { labelIds, labelWords, withLabels } from "../../../ui/labels";
import LabelFilter, { type Labels } from "../../../ui/LabelFilter";
import MineChips from "../../../ui/MineChips";
import TypeChips from "../../../ui/TypeChips";
import { isMine, useMine, type Mine } from "../../../ui/mine";
import ExploreMap, { PlaceChips } from "../../../ui/ExploreMap";
import { useDrinkListByLocation } from "@/api/drinks/drinks_by_location";
import { usePlaceCounts } from "@/api/menus";
import { useCanEdit } from "../../../ui/editing";
import { useCoordinates } from "@/api/geolocalisation/coords";
import { useBuddies } from "@/api/friends";
import { CountUp } from "../../../ui/motion";
import { haptic } from "../../../ui/haptics";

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
function Pane({ query, recent, all, matches, row, isPending, error, recentTitle, suggestedTitle, clear, idKey = "id", newHref, rank, order, list: listKey, first }: PaneProps & {
  all: any[] | undefined; matches: (x: any, q: string) => boolean; row: (x: any) => ReactElement; isPending: boolean; error: unknown;
  recentTitle: string; suggestedTitle: string; idKey?: string; newHref?: string;
  /** Puts the list in suggestion order; without it the section is honestly "everything". */
  rank?: (list: any[]) => any[];
  /** Narrows or orders the results of this search. */
  order?: (results: any[], q: string) => any[];
  /** Names what is listed (its filters too), for how far it had been scrolled. */
  list: string;
  /** Some to list first, under a title of their own. */
  first?: { title: string; has: (x: any) => boolean };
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
  }, [list, query]);
  const suggested = (rank ? rank(list) : list).filter((x) => !recentIds.has(String(x[idKey])));
  const leading = first ? suggested.filter(first.has) : [];
  const others = first ? suggested.filter((x) => !first.has(x)) : suggested;
  const searching = !!query.trim();
  const long = searching ? results : others;
  const { n, end, more } = useMoreRows(searching ? `${listKey} “${query.trim()}”` : listKey, long.length);
  const tail = more ? <div ref={end} aria-hidden="true" /> : null;
  const grid = (items: any[]) => <ul className="list list--cards list--panel grid grid--2 grid--3">{items.map((x) => <li key={String(x[idKey])}>{row(x)}</li>)}</ul>;

  if (error) return <ErrorNotice error={error} />;
  if (isPending) return <SkeletonList rows={7} />;
  if (searching) {
    return results.length ? <Section title={getString("explore.search_results")}>{grid(results.slice(0, n))}{tail}</Section> : (
      <Empty title={getString("explore.no_results")} action={newHref && canEdit ? <BigButton onClick={() => router.push(newHref)}>{t("Add “%{q}”", { q: query.trim() })}</BigButton> : undefined} />
    );
  }
  return (
    <>
      {recentNow.length ? <Section title={recentTitle} link={<button type="button" className="section-link" onClick={clear}>{t("Clear")}</button>}>{grid(recentNow)}</Section> : null}
      {leading.length ? <Section title={first!.title}>{grid(leading)}</Section> : null}
      {others.length ? <Section title={leading.length ? t("Other coffees") : suggestedTitle}>{grid(others.slice(0, n))}{tail}</Section> : leading.length ? null : <Empty title={t("Nothing here yet")} />}
    </>
  );
}

const TITLES: Record<Mine, string> = { liked: "Coffees you like", not: "Not for me", done: "Coffees you've had" };
const PLACE_TITLES: Record<Mine, string> = { liked: "Places you like", not: "Not for me", done: "Places you've been" };

function Drinks(p: PaneProps) {
  const { getString } = useStrings();
  const { userId } = useAuth();
  const { data, isPending, error } = useDrinkList();
  // At a café: what's served there first. Otherwise the list is just every drink.
  const { data: current } = useUserVisitCurrent(userId);
  const barId = current?.location?.id;
  const { data: atBar } = useDrinkListByLocation(barId ? Number(barId) : undefined);
  const served = useMemo(() => new Set(((atBar as any[]) ?? []).map((d: any) => String(d.id))), [atBar]);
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
  // Yours (liked, not for you, had) and the kind. In the address, so they're still there on the way back.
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
  const { data: at = {} } = usePlaceCounts();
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
      first={!filtered && !heading && served.size ? { title: t("Served at %{bar}", { bar: current?.location?.name ?? "" }), has: (d) => served.has(String(d.id)) } : undefined}
      recentTitle={getString("explore.recent_drinks")} suggestedTitle={filtered ? t(TITLES[filtered]) : heading || types.find(([id]) => id === type)?.[1] || t("All coffees")}
      matches={(d, q) => exact(d, q) || (q.length >= 4 && nearMiss(normalizeString(d.name), q))}
      order={(found, q) => {
        // The near misses are for a typo: only when nothing really matches.
        const real = found.filter((d) => exact(d, q));
        return real.length ? real : found;
      }}
      row={(d) => <DrinkRow drink={d} press where={searching && at[d.id] ? t(at[d.id] === 1 ? "At 1 place" : "At %{n} places", { n: at[d.id] }) : undefined} onClick={() => p.open(d)} />} />
    </>
  );
}

function Locations(p: PaneProps) {
  const { getString } = useStrings();
  const { data, isPending, error } = useLocationList();
  // "Home / Shop" and "Away" are check-in choices, not places to explore.
  const real = (l: any) => l.id !== LOCATION_HOME_ID && l.id !== LOCATION_AWAY_ID;
  // Nearest first, with how far each one is.
  const { coords } = useCoordinates();
  const places = useMemo(() => (data ?? []).filter(real).map((l: any) =>
    coords && l.latitude != null && l.longitude != null ? { ...l, distance: metres(coords as any, { latitude: Number(l.latitude), longitude: Number(l.longitude) }) } : l,
  ), [data, coords]);
  const near = places.some((l: any) => l.distance != null);
  // The places as a list, or on a phone as a map (`view=map`).
  const computer = useComputer();
  const { view = savedView(), type: typeParam, mine: mineParam, has: hasParam } = useLocalSearchParams<{ view?: string; type?: string; mine?: string; has?: string }>();
  const has = useMemo(() => labelIds(hasParam), [hasParam]);
  const { data: amenities = [] } = usePlaceAttributes();
  // The type filter is in the address, so switching between map and list keeps it.
  const type = typeParam || null;
  const mine = isMine(mineParam) ? mineParam : null;
  const ids = useMine("locations");
  const total = useMemo(() => tally(places, ids), [places, ids]);
  // Each filter counts what the other leaves.
  const ticked = useMemo(() => withLabels(places, has), [places, has]);
  const yours = useMemo(() => tally(type ? ticked.filter((l: any) => l.type?.name === type) : ticked, ids), [ticked, ids, type]);
  const shown = useMemo(() => (mine ? ticked.filter((l: any) => ids[mine].has(Number(l.id))) : ticked), [ticked, ids, mine]);
  const types = useMemo(() => [...new Set(places.map((l: any) => l.type?.name).filter(Boolean) as string[])].sort(), [places]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const l of shown as any[]) if (l.type?.name) c[l.type.name] = (c[l.type.name] ?? 0) + 1; return c; }, [shown]);
  const show = (v: "list" | "map") => {
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* blocked storage: it just isn't remembered */ }
    go({ view: v });
  };
  const go = (params: { view?: string; type?: string | null; mine?: Mine | null; has?: number[] }) => {
    const next: Record<string, string> = { tab: ADDRESS.locations };
    const v = "view" in params ? params.view : view;
    const ty = "type" in params ? params.type : type;
    if (v) next.view = v;
    if (ty) next.type = ty;
    const mi = "mine" in params ? params.mine : mine;
    if (mi) next.mine = mi;
    const ha = params.has ?? has;
    if (ha.length) next.has = ha.join(",");
    router.replace({ pathname: "/explore", params: next });
  };
  const onType = (ty: string | null) => go({ type: ty });
  const filter = { counts: yours, total, value: mine, onChange: (m: Mine | null) => go({ mine: m }), done: t("You've been here") };
  const labels: Labels = { kind: "places", options: amenities, value: has, onChange: (x) => go({ has: x }), all: places, list: places.filter((l: any) => (!type || l.type?.name === type) && (!mine || ids[mine].has(Number(l.id)))) };
  const me = coords && (coords as any).accuracy > 0 ? { latitude: Number((coords as any).latitude), longitude: Number((coords as any).longitude) } : null;
  if (!p.query.trim() && view === "map" && !computer) {
    if (isPending) return <SkMap only />;
    if (error) return <ErrorNotice error={error} />;
    return <ExploreMap labels={labels} types={types} places={shown} mine={filter} me={me} type={type} onType={onType} onList={() => show("list")} />;
  }
  const rank = near ? (list: any[]) => [...list].sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : undefined;
  return (
    <>
    {!p.query.trim() ? <PlaceChips labels={labels} mine={filter} types={types} counts={counts} type={type} onType={onType} switchTo="map" onSwitch={computer ? undefined : () => show("map")} /> : null}
    <Pane {...p} recent={(mine || has.length) && !p.query.trim() ? [] : p.recent.filter(real)} all={p.query.trim() ? places : type ? shown.filter((l: any) => l.type?.name === type) : shown} isPending={isPending} error={error} newHref="/places/new?from=explore" rank={rank} list={`places ${type ?? ""} ${mine ?? ""} ${has}`}
      recentTitle={getString("explore.recent_locations")} suggestedTitle={mine ? t(PLACE_TITLES[mine]) : names(amenities, has) || (near ? t("Near you") : t("All places"))}
      matches={(l, q) => [l.name, l.address, l.type?.name].some((s) => normalizeString(s ?? "").includes(q))}
      row={(l) => <LocationRow location={l} press onClick={() => p.open(l)} />} />
    </>
  );
}

function Users(p: PaneProps) {
  const { getString } = useStrings();
  const { userId } = useAuth();
  const { data, isPending, error } = useUserList();
  // Everyone, your buddies, or the others (someone you've only asked isn't one yet). In the address, for the way back.
  const { buddies, isPending: buddiesPending } = useBuddies(userId);
  const { people } = useLocalSearchParams<{ people?: string }>();
  const show = people === "buddies" || people === "others" ? people : "all";
  const mates = useMemo(() => new Set(buddies.map((b) => String(b.user_id))), [buddies]);
  const isMate = (u: any) => mates.has(String(u.user_id));
  const others = useMemo(() => (data ?? []).filter((u: any) => u.user_id !== userId), [data, userId]);
  const n = others.filter(isMate).length;
  const chips: [typeof show, string, number][] = [["all", t("All"), others.length], ["buddies", t("Mates"), n], ["others", t("Not mates yet"), others.length - n]];
  const searching = !!p.query.trim();
  const listed = searching || show === "all" ? others : others.filter((u: any) => isMate(u) === (show === "buddies"));
  // New faces first.
  const rank = (list: any[]) => [...list].sort((a, b) => Number(isMate(a)) - Number(isMate(b)));
  return (
    <>
    {!searching && !isPending && !buddiesPending && (n || show !== "all") ? (
      <div className="map-chips map-chips--static" role="group" aria-label={t("Filter people")}>
        {chips.map(([k, label, count]) => (
          <button key={k} type="button" className="map-chip" aria-pressed={show === k} disabled={!count && show !== k} onClick={() => { haptic("tick"); router.replace({ pathname: "/explore", params: k === "all" ? { tab: ADDRESS.users } : { tab: ADDRESS.users, people: k } }); }}>
            {label}<span className="map-chip-n"><CountUp value={count} ms={350} /></span>
          </button>
        ))}
      </div>
    ) : null}
    <Pane {...p} recent={searching || show === "all" ? p.recent : []} all={listed} isPending={isPending || buddiesPending} error={error} idKey="user_id" rank={rank} list={`people ${show}`}
      recentTitle={getString("explore.recent_users")} suggestedTitle={show === "buddies" ? t("Your mates") : show === "others" ? t("Not mates yet") : t("Everyone")}
      matches={(u, q) => [u.username, u.f_name, u.l_name, `${u.f_name} ${u.l_name}`].some((s) => normalizeString(s ?? "").includes(q))}
      row={(u) => <UserRow user={u} photo={36} press="main" onClick={() => p.open(u)} />} />
    </>
  );
}
