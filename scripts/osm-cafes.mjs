#!/usr/bin/env node
/**
 * Marseille's cafés, coffee shops and roasters from OpenStreetMap → convex/data/marseille-cafes.json,
 * which `npx convex run seed:cafes` loads (adds new places, and only fills what's empty in known ones).
 *
 *   node scripts/osm-marseille.mjs            # fetch from the Overpass API
 *   node scripts/osm-marseille.mjs raw.json   # or convert a saved Overpass response
 *
 * Addresses OpenStreetMap doesn't have come from the State's address base and its business register (see address()).
 *
 * Data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright):
 * the app credits it on its maps.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "convex/data/marseille-cafes.json");
const QUERY = `[out:json][timeout:90];
area["boundary"="administrative"]["admin_level"="8"]["name"="Marseille"]->.m;
(nwr["amenity"="cafe"]["name"](area.m);
nwr["shop"="coffee"]["name"](area.m);
nwr["craft"~"roaster"]["name"](area.m););
out center tags;`;

async function load() {
  const file = process.argv[2];
  if (file) return JSON.parse(fs.readFileSync(file, "utf8"));
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "osm-seed/0.1" },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!res.ok) throw new Error(`Overpass answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]; // index + 1 = the app's day: 1 = Monday … 7 = Sunday

/** "Mo-Fr 17:00-01:00; Sa,Su 15:00-02:00" → rows. Anything fancier (PH, months, "off", sunset) → none. */
function hours(spec) {
  // Public holidays, and one-off dates in a given year, have no place in the app: the ordinary week still counts.
  spec = spec?.split(";").filter((r) => !/^\s*(PH|SH|20\d\d)\b/.test(r)).join(";");
  if (!spec || /PH|SH|sunset|sunrise|week|\[|"|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/.test(spec)) return [];
  const rows = [];
  // Some mappers separate day rules with ", " instead of "; " ("Mo-Th 18:00-23:30, Fr-Su 18:00-02:30").
  const rules = spec.replace(/,\s+(?=(?:Mo|Tu|We|Th|Fr|Sa|Su)\b)/g, ";").split(";");
  for (const rule of rules.map((r) => r.trim()).filter(Boolean)) {
    if (rule === "24/7") return [{ days: [1, 2, 3, 4, 5, 6, 7], open: "00:00", close: "23:59" }];
    const m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)?\s*(.*)$/);
    if (!m) return [];
    const [, dayPart, timePart] = m;
    if (/^off$|^closed$/i.test(timePart)) continue;
    const days = new Set();
    for (const d of (dayPart ?? "Mo-Su").split(",").filter(Boolean)) {
      const [a, b] = d.split("-").map((x) => DAYS.indexOf(x));
      if (a < 0 || (b !== undefined && b < 0)) return [];
      if (b === undefined) days.add(a);
      else for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; } // Fr-Mo wraps
    }
    for (const span of timePart.split(",").map((s) => s.trim())) {
      const t = span.match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\+?$/);
      if (!t) return [];
      const hhmm = (h, mm) => `${String(Number(h) % 24).padStart(2, "0")}:${mm}`;
      rows.push({ days: [...days].map((d) => d + 1).sort((x, y) => x - y), open: hhmm(t[1], t[2]), close: hhmm(t[3], t[4]) });
    }
  }
  return rows;
}

/**
 * In Marseille the map calls many cafes, brasseries, tobacconists and snack cafes "café". Coilà only wants the ones you'd go to
 * for a coffee, so those are left out by name, with a few that are really cafes or aren't open to everyone.
 */
const SKIP = /\bbars?\b|bar-|brass+erie|tabac|\bpmu\b|snack|buvette|cr[êe]pe|burger|bagelstein|\bresto\b|\bclub\b|c\.?r\.?o\.?u\.?s|nespresso|capsule|yoga|b[eè]er|glacier|ap[eé]rock|chaperon rouge|salle des machines|^la samaritaine$|^le petit nice$|^café$/i;

/**
 * A meal you'd go there for, not a coffee: left out too, unless the place says it's about coffee (its name, or a coffee
 * cuisine beside the meal), as Green Bear Coffee does beside its burgers.
 */
const MEAL = /(^|;)\s*(kebab|steak_house|pizza|burger|sushi|tacos|fried_chicken|chicken|grill|barbecue|friture|fish_and_chips|couscous|noodles|ramen|indian|chinese|thai)\s*(;|$)/i;

function type(tags) {
  const says = `${tags.name} ${tags.cuisine ?? ""}`;
  if (/roaster/.test(tags.craft ?? "") || /torr[ée]faction|br[ûu]lerie/i.test(tags.name)) return "Roastery";
  if (/salon de th|teahouse|cup of tea|infusion|[çc]ay\b/i.test(says)) return "Tea room";
  if (tags.shop === "coffee" || /coffee|starbucks|columbus|spécialité/i.test(says)) return "Coffee shop";
  return "Café";
}

function attrs(tags) {
  const out = [];
  const yes = (k) => tags[k] === "yes";
  if (yes("outdoor_seating")) out.push("Terrace");
  if (["wlan", "yes", "wifi"].includes(tags.internet_access) || yes("wifi")) out.push("Wi-Fi");
  if (yes("food") || (tags.cuisine ?? "").split(";").some((c) => c && !/^(coffee_shop|coffee|tea|teahouse|bubble_tea|ice_cream|cake|juice|chocolate)$/.test(c))) out.push("Food");
  if (yes("takeaway") || tags.takeaway === "only") out.push("Takeaway");
  if (/bakery|pastry|confectionery/.test(tags.shop ?? "") || /cake|pastry/.test(tags.cuisine ?? "")) out.push("Pastries");
  if (yes("coffee:specialty") || /cafés? de spécialité/i.test(tags.name)) out.push("Specialty coffee");
  if (/roaster/.test(tags.craft ?? "")) out.push("Roasts its own");
  if (yes("air_conditioning")) out.push("Air conditioning");
  if (tags.dog === "yes") out.push("Dog friendly");
  if (["payment:cards", "payment:credit_cards", "payment:debit_cards"].some((k) => tags[k] === "no") && !yes("payment:cards") && !yes("payment:credit_cards") && !yes("payment:debit_cards")) out.push("Cash only");
  if (tags.wheelchair === "yes") out.push("Wheelchair access");
  return out;
}

const instagram = (v) => {
  if (!v) return undefined;
  const handle = v.replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/[/?].*$/, "");
  return handle || undefined;
};

// --------------------------------------------------------------- addresses
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Two spellings of one street: "RUE FELIX PYAT", "Rue Félix Pyat". The kind of street and the little words don't count. */
const core = (s) => plain(s).split(" ").slice(1).filter((w) => !["de", "du", "des", "la", "le", "les", "l", "d"].includes(w)).map((w) => ({ saint: "st", sainte: "ste", general: "gal", marechal: "mal" })[w] ?? w).join(" ");

/** The street and postcode at each point, from the State's address base (Base Adresse Nationale). */
async function reverse(points) {
  const form = new FormData();
  form.set("data", new Blob([["id,lat,lon", ...points.map((p) => `${p.osmId},${p.lat},${p.lng}`)].join("\n")]), "points.csv");
  form.set("index", "address");
  const res = await fetch("https://data.geopf.fr/geocodage/reverse/csv", { method: "POST", body: form });
  if (!res.ok) throw new Error(`The address base answered ${res.status}`);
  const [head, ...rows] = (await res.text()).trim().split(/\r?\n/).map((l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")));
  return new Map(rows.map((r) => [r[0], Object.fromEntries(head.map((h, i) => [h, r[i]]))]));
}

/** Businesses by number (SIRET), from the public register: their address, and whether they've closed. */
async function register(sirets) {
  const out = new Map();
  const list = [...sirets];
  const start = Date.now();
  await Promise.all(list.map(async (s, i) => {
    await new Promise((r) => setTimeout(r, i * 170)); // it takes 7 requests a second
    const j = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${s}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    for (const co of j?.results ?? []) for (const e of [...(co.matching_etablissements ?? []), co.siege]) if (e?.siret === s) out.set(s, e);
  }));
  console.log(`  register: ${out.size} of ${list.length} businesses (${Math.round((Date.now() - start) / 1000)} s)`);
  return out;
}

/** Every street of Marseille as the map spells it: the address base has lost its accents and capitals. */
async function streets() {
  const query = `[out:json][timeout:50];area["boundary"="administrative"]["admin_level"="8"]["name"="Marseille"]->.m;(way["highway"]["name"](area.m);nwr["place"="square"]["name"](area.m););out tags;`;
  const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "osm-seed/0.1" }, body: new URLSearchParams({ data: query }) });
  if (!res.ok) throw new Error(`Overpass answered ${res.status}`);
  return new Map((await res.json()).elements.map((e) => [plain(e.tags.name), e.tags.name]));
}

/**
 * The address of a place the map has none for. Checked against the 96 it does have: the address base names the right
 * street 9 times in 10, but the right number only 3 in 4. So the number is given when the register, which knows the
 * business itself, names the same street; otherwise the street alone.
 */
function address(near, business, names) {
  if (!near?.result_street || Number(near.result_distance) > 15) return {};
  const street = names.get(plain(near.result_street.replace(/ rn \d+$/i, ""))) ?? near.result_street.replace(/(^|[\s'-])(?!(?:de|du|des|la|le|les|et|d|l)\b)([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
  const reg = (business?.adresse ?? "").replace(/\s*13\d{3}\s.*$/, "").match(/^(\d+)\s*(BIS|TER)?\s+([A-Z].*)$/);
  const sure = reg && core(reg[3]) === core(near.result_street);
  return { address: sure ? `${reg[1]}${reg[2] ? ` ${reg[2].toLowerCase()}` : ""} ${street}` : street };
}

/** Cafés the map doesn't have yet, added by hand. Once it does, the map's own is left out as the same place. */
const BY_HAND = [
  { osmId: "coila/rosso", name: "Rosso", address: "29 Rue Pavillon", postcode: "13001", lat: 43.295216, lng: 5.376618, type: "Coffee shop", attrs: ["Food", "Pastries", "Laptop friendly", "Power sockets", "Board games", "Terrace", "All-gender toilet"], website: "https://www.cafe-rosso.com/", instagram: "rossocafemarseille_", hours: [{ days: [1, 2, 3, 4, 5, 6], open: "08:00", close: "20:00" }] },
  // Its Instagram (January 2027): specialty coffee and a lunch canteen.
  { osmId: "coila/pause", name: "Pause", address: "38 Rue Papety", postcode: "13007", lat: 43.290753, lng: 5.356891, type: "Coffee shop", attrs: ["Specialty coffee", "Food"], instagram: "pause.marseille", hours: [{ days: [2, 3, 4, 5], open: "08:30", close: "17:30" }, { days: [6, 7], open: "09:00", close: "18:00" }] },
  // Its Instagram (January 2027): a natural wine bar and cave à manger that's also the neighbourhood café. No hours given.
  { osmId: "coila/grand-ecart", name: "Grand Écart", address: "18 Rue Fontange", postcode: "13006", lat: 43.292076, lng: 5.385083, type: "Café", attrs: ["Food"], instagram: "grandecart.marseille", hours: [] },
  // Its Instagram (January 2027): roasted in Marseille since 2017, a coffee shop too. No hours given.
  { osmId: "coila/deep", name: "Deep", address: "15 Rue Glandevès", postcode: "13001", lat: 43.293489, lng: 5.375151, type: "Coffee shop", attrs: ["Specialty coffee", "Roasts its own"], instagram: "deepcoffeeroasters", hours: [] },
  // Its Instagram (January 2027): a coffee shop with Syrian pastries, breakfast and lunch. No hours given.
  { osmId: "coila/le-60", name: "Le 60' Coffee Shop", address: "60 Rue de la République", postcode: "13002", lat: 43.300944, lng: 5.37052, type: "Coffee shop", attrs: ["Pastries", "Food"], instagram: "le60coffeeshop", hours: [] },
  // Its Instagram (January 2027): from 5 January.
  { osmId: "coila/daily-cafe", name: "Daily Café", address: "72 Rue Sainte", postcode: "13007", lat: 43.291591, lng: 5.370982, type: "Café", attrs: ["Food"], instagram: "dailycafe.marseille", hours: [{days: [2,3,4,5], open: "08:30", close: "17:30"}, {days: [6], open: "09:00", close: "16:00"}] },
  // Its Instagram (January 2027): specialty coffee and pancakes all day. No hours given.
  { osmId: "coila/kosei", name: "Kōsei Café", address: "11 Rue Haxo", postcode: "13001", lat: 43.294344, lng: 5.377105, type: "Coffee shop", attrs: ["Specialty coffee", "Food"], instagram: "kosei.marseille", hours: [] },
  // Its Instagram (January 2027): tiramisu and coffee.
  { osmId: "coila/ciaomisu", name: "CiAOMiSU!", address: "148 Rue Jean Mermoz", postcode: "13008", lat: 43.271855, lng: 5.386759, type: "Coffee shop", attrs: ["Pastries", "Takeaway"], instagram: "ciaomisu.shop", hours: [{days: [1,2,3,4,5,6], open: "09:30", close: "19:00"}, {days: [7], open: "09:30", close: "14:00"}] },
  // Its Instagram (January 2027): laptops welcome, but not at lunch or on Saturdays.
  { osmId: "coila/boni", name: "Boni", address: "97 Rue d'Endoume", postcode: "13007", lat: 43.287077, lng: 5.364436, type: "Café", attrs: ["Food", "Laptop friendly"], website: "https://www.boni-marseille.fr", instagram: "boni.marseille", hours: [{days: [1,2,3,4,5], open: "08:30", close: "17:30"}, {days: [6], open: "09:30", close: "14:00"}] },
  // Its Instagram (January 2027): a florist with coffee and cakes. No hours given.
  { osmId: "coila/butinerie", name: "La Butinerie", address: "101 Rue Sainte", postcode: "13007", lat: 43.291247, lng: 5.369713, type: "Café", attrs: ["Pastries"], website: "https://www.labutinerie.co", instagram: "labutinerie.marseille", hours: [] },
  // Its Instagram (January 2027): boba tea and coffee, in two shops.
  { osmId: "coila/matcha-thurner", name: "Mat'Chà", address: "20 Boulevard Théodore Thurner", postcode: "13006", lat: 43.292021, lng: 5.383222, type: "Coffee shop", attrs: [], instagram: "mat_cha_marseille", hours: [{days: [2,3,4,5,6,7], open: "12:00", close: "19:00"}] },
  { osmId: "coila/matcha-charras", name: "Mat'Chà", address: "25 Rue Charras", postcode: "13007", lat: 43.290476, lng: 5.357487, type: "Coffee shop", attrs: [], instagram: "mat_cha_marseille", hours: [{days: [2,3,4,5,6,7], open: "12:00", close: "19:00"}] },
];

/** What the map can't say: where you can settle in and work, from Le Bonbon's and Coworker Malin's guides (December 2026). */
const ALSO = {
  "node/7682985239": ["Laptop friendly"], // 7VB
  "node/5122261477": ["Laptop friendly"], // Black Bird Coffee
  "node/13464790801": ["Laptop friendly"], // krm
  "node/13566022301": ["Laptop friendly", "Power sockets"], // Mo:stera
  "node/11486730145": ["Laptop friendly"], // Te miti, on weekdays
};

const raw = await load();
const seen = new Set();
const cafes = [];
for (const e of raw.elements ?? []) {
  const t = e.tags ?? {};
  const lat = e.lat ?? e.center?.lat;
  const lng = e.lon ?? e.center?.lon;
  if (!t.name || lat == null || lng == null) continue;
  if (SKIP.test(t.name) || !(t.amenity === "cafe" || t.shop === "coffee" || /roaster/.test(t.craft ?? ""))) continue;
  if (MEAL.test(t.cuisine ?? "") && !/coffee|caf[eé]/i.test(`${t.name} ${t.cuisine}`)) continue; // a restaurant the map calls a café
  if (t.disused === "yes" || t["disused:amenity"] || t.opening_hours === "closed") continue;
  // The same café mapped as a point and a building: keep one.
  const key = `${t.name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const street = t["addr:street"];
  const site = t.website ?? t["contact:website"];
  cafes.push({
    siret: t["ref:FR:SIRET"]?.replace(/\s/g, "").slice(0, 14),
    osmId: `${e.type}/${e.id}`,
    name: t.name.trim(),
    address: street ? [t["addr:housenumber"], street].filter(Boolean).join(" ") : undefined,
    postcode: t["addr:postcode"],
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    type: type(t),
    attrs: [...new Set([...attrs(t), ...(ALSO[`${e.type}/${e.id}`] ?? [])])],
    website: site,
    phone: t.phone ?? t["contact:phone"],
    instagram: instagram(t["contact:instagram"] ?? t.instagram),
    hours: hours(t.opening_hours),
  });
}

const before = new Set(fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")).cafes.map((b) => b.osmId) : []);
const [near, businesses, names] = await Promise.all([reverse(cafes), register(new Set(cafes.map((b) => b.siret).filter((s) => s?.length === 14))), streets()]);
const closed = [];
for (const b of [...cafes]) {
  const business = businesses.get(b.siret);
  const at = near.get(b.osmId);
  if (business?.etat_administratif === "F") {
    // Closed, or only sold: a place already in the app stays until someone's been to look. A new one isn't added.
    closed.push(`${b.name} (${business.date_fermeture})${before.has(b.osmId) ? "" : ", not added"}`);
    if (!before.has(b.osmId)) { cafes.splice(cafes.indexOf(b), 1); continue; }
  }
  if (!b.address) Object.assign(b, address(at, business, names));
  b.postcode ??= at?.result_postcode && Number(at.result_distance) <= 50 ? at.result_postcode : undefined;
  delete b.siret;
}
cafes.push(...BY_HAND);
// The same place under two names or two kinds ("Café Le Flint", "Le Flint"): the one already in the app wins, then the first.
const short = (s) => plain(s).replace(/\b(bar|pub|le|la|les|l|cafe|cave|caves|brasserie|tabac|du|de|des)\b/g, "").replace(/\s+/g, " ").trim();
const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 81000);
for (const b of [...cafes]) {
  if (before.has(b.osmId) || BY_HAND.includes(b)) continue;
  const twin = cafes.find((o) => o !== b && short(o.name) && short(o.name) === short(b.name) && metres(o, b) < 80);
  if (twin) { console.log(`  same place: ${b.name} = ${twin.name}`); cafes.splice(cafes.indexOf(b), 1); }
}
cafes.sort((a, b) => a.name.localeCompare(b.name, "fr"));

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ source: "© OpenStreetMap contributors, ODbL. Addresses: Base Adresse Nationale and Recherche d'entreprises, Licence Ouverte", fetched: new Date().toISOString().slice(0, 10), cafes }, null, 1) + "\n");
const count = (f) => cafes.filter(f).length;
console.log(`Closed in the register (check before removing):\n  ${closed.join("\n  ")}`);
console.log(`${cafes.length} places → ${path.relative(ROOT, OUT)}`);
console.log(`  types: ${Object.entries(cafes.reduce((m, b) => ((m[b.type] = (m[b.type] ?? 0) + 1), m), {})).map(([k, v]) => `${k} ${v}`).join(", ")}`);
console.log(`  with address ${count((b) => b.address)}, hours ${count((b) => b.hours.length)}, website ${count((b) => b.website)}, amenities ${count((b) => b.attrs.length)}`);
