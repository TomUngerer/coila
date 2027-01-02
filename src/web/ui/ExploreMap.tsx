/**
 * Explore → Places as a map: every bar as a pin, filter chips on top, and a
 * swipeable row of cards at the bottom, nearest first. It opens on the streets around you.
 * Swiping the cards moves the map to that place; tapping a pin brings up its card.
 */
import PressButton from "./PressButton";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MAP_CREDIT } from "./mapCredit";
import { Link } from "../router";
import { ago } from "./ago";
import Icon from "./Icon";
import { placeIcon } from "./placeIcon";
import PlaceMark from "./PlaceMark";
import MineChips, { type MineFilter } from "./MineChips";
import { currentLang, t } from "./i18n";
import { haptic } from "./haptics";
import { useLastPersonByPlace, type PlacePerson } from "@/api/visits";
import TypeChips from "./TypeChips";
import { useMe } from "@/api/me";
import { reducedMotion } from "./motionPrefs";
import LabelFilter, { type Labels } from "./LabelFilter";
import { CountUp } from "./motion";
import OpenWord from "./OpenWord";
import type { Hours } from "./openNow";

/** What's open right now: how many, and the switch to see only those. */
export type OpenFilter = { value: boolean; onChange: (on: boolean) => void; count: number };

type Place = { id: number; name: string; latitude?: number | null; longitude?: number | null; address?: string | null; type?: { name?: string } | null; distance?: number; hours?: Hours[] };

const PIN = (on: boolean) =>
  L.divIcon({
    className: "map-pin-wrap",
    html: `<span class="map-pin${on ? " is-on" : ""}"><svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 32 12 32s12-11.2 12-20.1C24 5.3 18.6 0 12 0z"/><circle cx="12" cy="12" r="3.6"/></svg></span>`,
    // Wider than the pin it holds, for a thumb (app.css centres it).
    iconSize: [44, 44],
    iconAnchor: [22, 44],
  });
/** Pins that would cover each other, as one: how many are there. */
const GROUP = (n: number) =>
  L.divIcon({ className: "map-pin-wrap", html: `<span class="map-group">${n}</span>`, iconSize: [44, 44], iconAnchor: [22, 22] });
/** Closer than this on screen, two pins are hard to tell apart (px). From STREETS on, every pin stands alone. */
const TOUCH = 42, STREETS = 17;
/** The Vieux-Port: where the map starts when the phone doesn't say where it is. */
const CENTRE: [number, number] = [43.2951, 5.3741];
/** How many places the map frames around you. */
const NEAREST = 8;
const ME = L.divIcon({ className: "map-me-wrap", html: '<span class="map-me"></span>', iconSize: [18, 18], iconAnchor: [9, 9] });

/**
 * The row over the map (and above the list): the switch to the other view, then All and
 * one chip per place type. The type lives in the page address, so it survives the switch.
 */
export function PlaceChips({ types, type, onType, switchTo, onSwitch, floating, counts, mine, labels, open }: { open?: OpenFilter; mine?: MineFilter; labels?: Labels; counts?: Record<string, number>; types: string[]; type: string | null; onType: (t: string | null) => void; switchTo: "list" | "map"; onSwitch?: () => void; floating?: boolean }) {
  return (
    <div className={floating ? "map-chips" : "map-chips map-chips--static"} role="group" aria-label={t("Filter places")}>
      {onSwitch ? (
        <PressButton className="map-chip map-chip--switch" onClick={onSwitch}>
          <Icon name={switchTo === "list" ? "list" : "map"} size={14} /> <span className="chip-word">{switchTo === "list" ? t("List") : t("Map")}</span>
        </PressButton>
      ) : null}
      {labels ? <LabelFilter {...labels} /> : null}
      {open && (open.count || open.value) ? <button type="button" className="map-chip" aria-pressed={open.value} onClick={() => { haptic("tick"); open.onChange(!open.value); }}>{t("Open")}<span className="map-chip-n"><CountUp value={open.count} ms={350} /></span></button> : null}
      {mine ? <MineChips {...mine} /> : null}
      <TypeChips types={types.map((ty) => [ty, ty])} value={type} onChange={onType} counts={counts} />
    </div>
  );
}

/** The café opened from the map, and how close the map was. Kept on this screen's entry in the history, so only going back to it finds it. */
type Left = { id: number; zoom: number };
const leftAt = () => (history.state as { map?: Left } | null)?.map ?? null;
const leave = (map: Left) => history.replaceState({ ...(history.state as object | null), map }, "");

export default function ExploreMap({ places, me, onList, type, onType, mine, labels, types, open }: { open?: OpenFilter; types: string[]; mine?: MineFilter; labels?: Labels; places: Place[]; me: { latitude: number; longitude: number } | null; onList: () => void; type: string | null; onType: (t: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const [height, setHeight] = useState(480);
  /** Back from a café: the map is still on it. */
  const [back] = useState(leftAt);
  const [selected, setSelected] = useState<number | null>(back?.id ?? null);
  const [zoom, setZoom] = useState(15);
  const fromPin = useRef(false);
  /** What the map was last framed for. */
  const framed = useRef("");
  /** Has a card or pin been touched yet? */
  const chosen = useRef(!!back);
  /** Where the selected card was in the row. */
  const spot = useRef(-1);

  const located = useMemo(() => places.filter((p) => p.latitude != null && p.longitude != null), [places]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const p of located) if (p.type?.name) c[p.type.name] = (c[p.type.name] ?? 0) + 1; return c; }, [located]);
  const shown = useMemo(() => located.filter((p) => !type || p.type?.name === type), [located, type]);
  const { data: people } = useLastPersonByPlace();
  const personAt = useMemo(() => new Map((people ?? []).map((x) => [x.location_id, x])), [people]);
  // Cards: nearest first (they say who is there); with no distances, where someone is right now comes first.
  const cards = useMemo(() => {
    const since = (p: Place) => +new Date(personAt.get(p.id)?.since ?? 0) || 0;
    const far = (p: Place) => p.distance ?? Number.MAX_VALUE; // not Infinity: two of them subtract to NaN
    const middle = L.latLng(CENTRE), off = (p: Place) => middle.distanceTo([Number(p.latitude), Number(p.longitude)]);
    const here = (p: Place) => (personAt.get(p.id)?.here ? since(p) : 0);
    return [...shown].sort((a, b) => far(a) - far(b) || here(b) - here(a) || off(a) - off(b));
  }, [shown, personAt]);

  // Fill the screen down to the search bar.
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      if (!el) return;
      const bar = el.closest(".explore")?.querySelector(".explore-search");
      const end = bar?.getBoundingClientRect().top || window.innerHeight;
      setHeight(Math.max(360, end - el.getBoundingClientRect().top - window.scrollY));
    };
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);
  useEffect(() => { map.current?.invalidateSize(); }, [height]);

  // The map, once.
  useEffect(() => {
    if (!mapEl.current) return;
    const m = L.map(mapEl.current, { zoomControl: false, attributionControl: true, center: CENTRE, zoom: 15 });
    m.attributionControl.setPrefix(false).setPosition("topright");
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: MAP_CREDIT }).addTo(m);
    m.on("zoomend", () => setZoom(m.getZoom()));
    map.current = m;
    return () => { m.remove(); map.current = null; markers.current.clear(); framed.current = ""; };
  }, []);

  // Frame the nearest when it opens, when we learn where you are, and when the filter changes.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const frame = `${open?.value ?? ""}|${mine?.value ?? ""}|${type ?? ""}|${!!me}`;
    const returned = back && selected === back.id ? shown.find((p) => p.id === back.id) : undefined;
    if (returned && framed.current !== frame) {
      if (!framed.current) { m.setView([Number(returned.latitude), Number(returned.longitude)], back!.zoom, { animate: false }); setZoom(m.getZoom()); }
      framed.current = frame;
    } else if (shown.length && framed.current !== frame) {
      framed.current = frame;
      const from = L.latLng(me ? [me.latitude, me.longitude] : CENTRE);
      const near = shown.map((p) => ({ at: [Number(p.latitude), Number(p.longitude)] as [number, number], far: from.distanceTo([Number(p.latitude), Number(p.longitude)]) })).sort((a, b) => a.far - b.far).slice(0, NEAREST);
      const pts = near.map((p) => p.at);
      // Far from all of them (another town), showing you too would zoom out to the whole region.
      if (me && near[0].far < 5000) pts.push([me.latitude, me.longitude]);
      m.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [40, 80], paddingBottomRight: [40, 150], maxZoom: 16, animate: false });
      setZoom(m.getZoom());
    }
  }, [shown, me?.latitude, me?.longitude]);

  // The pins, those too close to each other at this zoom as one. The selected one always stands alone, orange and in front.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const groups: { x: number; y: number; places: Place[] }[] = [];
    for (const p of shown) {
      const { x, y } = m.project([Number(p.latitude), Number(p.longitude)], zoom);
      const g = p.id === selected || zoom >= STREETS ? undefined : groups.find((o) => o.places[0].id !== selected && Math.hypot(o.x - x, o.y - y) < TOUCH);
      if (g) g.places.push(p); else groups.push({ x, y, places: [p] });
    }
    // Out of the Tab order, all hundred and more: the cards under the map, and the list, are the keyboard's way to the same cafés.
    // Only what changed is redrawn, so the others don't flicker and keep the keyboard's focus.
    const next = new Map(groups.map((g) => [g.places.length > 1 ? `g${g.places.map((p) => p.id)}` : `p${g.places[0].id}`, g.places]));
    for (const [key, mk] of markers.current) if (!next.has(key)) { mk.remove(); markers.current.delete(key); }
    for (const [key, all] of next) {
      const [p] = all, on = p.id === selected;
      const old = markers.current.get(key);
      if (old) { if (all.length === 1) { old.getElement()?.querySelector(".map-pin")?.classList.toggle("is-on", on); old.setZIndexOffset(on ? 10000 : 0); } continue; }
      const at = (x: Place) => [Number(x.latitude), Number(x.longitude)] as [number, number];
      if (all.length > 1) {
        const mid = L.latLngBounds(all.map(at));
        const mk = L.marker(mid.getCenter(), { icon: GROUP(all.length), title: t("%{n} places", { n: all.length }), keyboard: false, zIndexOffset: 500 }).addTo(m);
        mk.on("click", () => { chosen.current = true; haptic("tick"); m.fitBounds(mid, { paddingTopLeft: [40, 80], paddingBottomRight: [40, 150], maxZoom: STREETS, animate: !matchMedia("(prefers-reduced-motion: reduce)").matches }); });
        markers.current.set(key, mk);
      } else {
        const mk = L.marker(at(p), { icon: PIN(on), title: p.name, zIndexOffset: on ? 10000 : 0, keyboard: false, riseOnHover: true }).addTo(m);
        mk.on("click", () => { chosen.current = true; fromPin.current = true; haptic("tick"); setSelected(p.id); });
        markers.current.set(key, mk);
      }
    }
  }, [shown, selected, zoom]);

  // You.
  useEffect(() => {
    const m = map.current;
    if (!m || !me) return;
    const mk = L.marker([me.latitude, me.longitude], { icon: ME, interactive: false, keyboard: false }).addTo(m);
    return () => { mk.remove(); };
  }, [me?.latitude, me?.longitude]);

  // The map follows the selected pin; a pin tap scrolls its card into view.
  useEffect(() => {
    const p = cards.find((c) => c.id === selected);
    if (!p || !map.current) return;
    map.current.panTo([Number(p.latitude), Number(p.longitude)], { animate: !reducedMotion(), duration: 0.35 });
    if (fromPin.current) {
      fromPin.current = false;
      strip.current?.querySelector<HTMLElement>(`[data-place="${p.id}"]`)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", inline: "center", block: "nearest" });
    }
  }, [selected]);

  // Whichever card sits in the middle of the strip is the selected place.
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    let timer = 0;
    const onScroll = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const mid = el.getBoundingClientRect().left + el.clientWidth / 2;
        let bestId: number | null = null;
        let bestD = Infinity;
        el.querySelectorAll<HTMLElement>("[data-place]").forEach((c) => {
          const r = c.getBoundingClientRect();
          const d = Math.abs(r.left + r.width / 2 - mid);
          if (d < bestD) { bestD = d; bestId = Number(c.dataset.place); }
        });
        if (bestId != null && bestId !== selected) { haptic("tick"); setSelected(bestId); }
      }, 90);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { el.removeEventListener("scroll", onScroll); clearTimeout(timer); };
  }, [selected, cards]);

  // Start on the first card, also when who's there arrives a moment later and reorders them; not once you've chosen one.
  useEffect(() => {
    if (!cards[0]) return;
    const at = cards.findIndex((c) => c.id === selected), was = spot.current;
    spot.current = at;
    if (at >= 0 && chosen.current) {
      // Its card stays in the middle, wherever the new order puts it.
      const row = strip.current, card = row?.querySelector<HTMLElement>(`[data-place="${selected}"]`);
      if (row && card && at !== was) {
        const a = row.getBoundingClientRect(), b = card.getBoundingClientRect();
        row.scrollTo({ left: row.scrollLeft + b.left + b.width / 2 - a.left - a.width / 2, behavior: "instant" });
      }
      return;
    }
    setSelected(cards[0].id);
    if (strip.current) strip.current.scrollLeft = 0;
  }, [cards]);

  return (
    <div className="explore-map" ref={box} style={{ height }}>
      <div ref={mapEl} className="explore-map-canvas" role="application" aria-label={t("Map of places")} />
      <PlaceChips floating open={open ? { ...open, onChange: (x) => { open.onChange(x); setSelected(null); } } : undefined} labels={labels ? { ...labels, onChange: (x) => { labels.onChange(x); setSelected(null); } } : undefined} mine={mine ? { ...mine, onChange: (x) => { mine.onChange(x); setSelected(null); } } : undefined} types={types} counts={counts} type={type} onType={(ty) => { onType(ty); setSelected(null); }} switchTo="list" onSwitch={onList} />
      <ul className="map-cards" ref={strip} onClickCapture={(e) => { const id = Number((e.target as HTMLElement).closest<HTMLElement>("[data-place]")?.dataset.place); if (id && map.current) leave({ id, zoom: map.current.getZoom() }); }} onPointerDown={() => { chosen.current = true; }} onWheel={() => { chosen.current = true; }} onKeyDown={() => { chosen.current = true; }} aria-label={t("Places on the map")}>
        {cards.map((p) => {
          return (
            <li key={p.id} data-place={p.id} className="map-card-li">
              <PlaceCard place={p} person={personAt.get(p.id)} on={p.id === selected} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A place as a card, laid out like the list rows: its icon, its name over its type and who was there last, the distance. */
export function PlaceCard({ place: p, person, on }: { place: Place; person?: PlacePerson; on?: boolean }) {
  const { data: me } = useMe();
  const far = p.distance != null ? (p.distance >= 1000 ? `${(p.distance / 1000).toLocaleString(currentLang() === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 1 })}\u00a0km` : `${Math.round(p.distance)}\u00a0m`) : null;
  return (
    <Link href={`/places/${p.id}`} className="map-card" data-on={on || undefined}>
      <span className="map-card-icon"><Icon name={placeIcon(p.type?.name)} size={18} /></span>
      <span className="map-card-body">
        <span className="map-card-text marked"><span>{p.name}</span><PlaceMark id={p.id} /></span>
        <span className="map-card-meta">
          <OpenWord hours={p.hours} />{p.type?.name ?? t("Café")}{p.address ? ` · ${p.address}` : ""}
        </span>
        {person ? (
          <span className="map-card-who" data-here={person.here || undefined}><span className="sr-only">{t(person.here ? "There now:" : "Was there:")} </span>{[person.username === me?.username ? t("You") : person.username, ago(person.since)].filter(Boolean).join(" · ")}</span>
        ) : null}
      </span>
      {far ? <span className="map-card-far">{far}</span> : null}
    </Link>
  );
}
