/**
 * Data for an empty deployment: the kinds of coffee and place, the coffees, then the cafés. Each can be run again.
 *
 *   npx convex run seed:all
 *   npx convex run seed:cafes        # Marseille's cafés (OpenStreetMap)
 */
import { go } from "./outings";
import { v } from "convex/values";
import { env, internalMutation, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { nextNum } from "./lib/ids";
import { expiresAfter } from "./visits";
import cafesData from "./data/marseille-cafes.json";
import { notify } from "./lib/notify";
import { EDITOR_CHANGES } from "./lib/caps";

/** English, French. */
const DRINK_TYPES: [name: string, nameFr: string][] = [["Black", "Noir"], ["With milk", "Au lait"], ["Filter coffee", "Filtre"], ["Iced", "Glacé"], ["Sweet", "Gourmand"]];
/** A bar-tabac: a coffee at the counter, where the map's import leaves them out (scripts/osm-cafes.mjs); members add theirs. */
const LOCATION_TYPES: [name: string, nameFr: string][] = [["Café", "Café"], ["Coffee shop", "Coffee shop"], ["Roastery", "Torréfacteur"], ["Tea room", "Salon de thé"], ["Bar-tabac", "Bar-tabac"]];

/** The kinds of place missing here, and nothing else: safe on the live backend (`all` also puts back coffees).
 *
 *   npx convex run seed:placeKinds
 */
export const placeKinds = internalMutation({
  args: {},
  handler: async (ctx) => {
    const had = new Set((await ctx.db.query("locationTypes").take(100)).map((t) => t.name));
    const added = [];
    for (const [name, nameFr] of LOCATION_TYPES) if (!had.has(name)) { await ctx.db.insert("locationTypes", { num: await nextNum(ctx, "locationTypes"), name, nameFr }); added.push(name); }
    return added.length ? `Added: ${added.join(", ")}.` : "All there already.";
  },
});

const placeCopy = v.object({
  osmId: v.optional(v.string()),
  name: v.string(),
  address: v.optional(v.string()),
  postcode: v.optional(v.string()),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
  kind: v.optional(v.string()),
  labels: v.array(v.string()),
  instagram: v.optional(v.string()),
  website: v.optional(v.string()),
  phone: v.optional(v.string()),
  wifi: v.optional(v.string()),
  hours: v.array(v.object({ days: v.array(v.number()), open: v.string(), close: v.string() })),
});

/**
 * Dev backends only: makes these places as the live ones are (read there with `npx convex data locations --prod`). Found
 * by the map's id, or by name for one added by hand; a missing one is added. Kinds and labels go by name, so each backend
 * keeps its own ids and what points at them. Its hours are replaced. Answers how many changed and were added.
 */
export const copyPlaces = internalMutation({
  args: { places: v.array(placeCopy) },
  handler: async (ctx, { places }) => {
    if (env.DEV_EMAIL_INBOX !== "1") throw new Error("Copying places is for dev backends only.");
    const kinds = new Map((await ctx.db.query("locationTypes").take(100)).map((t) => [t.name, t._id]));
    const labels = new Map((await ctx.db.query("attributes").take(200)).filter((a) => a.type === "location").map((a) => [a.name, a._id]));
    let changed = 0, added = 0;
    const unknown = new Set<string>();
    for (const p of places) {
      const has = p.osmId
        ? await ctx.db.query("locations").withIndex("by_osm", (q) => q.eq("osmId", p.osmId)).unique()
        : (await ctx.db.query("locations").withSearchIndex("search_name", (q) => q.search("name", p.name)).take(10)).find((l) => !l.special && !l.osmId && l.name === p.name) ?? null;
      const typeId = p.kind ? kinds.get(p.kind) : undefined;
      if (p.kind && !typeId) unknown.add(`kind ${p.kind}`);
      const attributeIds = p.labels.flatMap((n) => { const id = labels.get(n); if (!id) unknown.add(`label ${n}`); return id ? [id] : []; });
      const fields = { name: p.name, address: p.address, postcode: p.postcode, latitude: p.latitude, longitude: p.longitude, typeId, attributeIds, instagram: p.instagram, website: p.website, phone: p.phone, wifi: p.wifi, osmId: p.osmId };
      let id: Id<"locations">;
      if (has) { id = has._id; await ctx.db.patch("locations", id, fields); changed++; } // undefined clears: the live one has none
      else { id = await ctx.db.insert("locations", { ...fields, num: await nextNum(ctx, "locations"), favouriteCount: 0 }); added++; }
      for (const h of await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", id)).take(50)) await ctx.db.delete("openingHours", h._id);
      for (const h of p.hours) await ctx.db.insert("openingHours", { num: await nextNum(ctx, "openingHours"), locationId: id, days: h.days, openTime: h.open, closeTime: h.close });
    }
    return { changed, added, unknown: [...unknown] };
  },
});

/** The labels missing here, and nothing else: safe on the live backend (`all` also puts back coffees).
 *
 *   npx convex run seed:placeLabels
 */
export const placeLabels = internalMutation({
  args: {},
  handler: async (ctx) => {
    const had = new Set((await ctx.db.query("attributes").take(200)).map((a) => a.name));
    const added = [];
    for (const a of ATTRIBUTES) if (!had.has(a.name)) { await ctx.db.insert("attributes", { num: await nextNum(ctx, "attributes"), ...a }); added.push(a.name); }
    return added.length ? `Added: ${added.join(", ")}.` : "All there already.";
  },
});

/** Every coffee, as you'd order it in Marseille: one name for both languages. The English words people search by are in src/shared/helpers/coffeeWords.ts. */
const COFFEES: Record<string, (string | [name: string, ...traits: string[]])[]> = {
  Black: ["Espresso", "Ristretto", "Double espresso", "Allongé", "Americano", ["Déca", "Decaf"], "Café turc"],
  "With milk": ["Noisette", "Cortado", "Flat white", "Cappuccino", "Latte", "Latte macchiato", "Café crème", "Café au lait"],
  "Filter coffee": ["Café filtre", "V60", "Café piston"],
  Iced: [["Cold brew", "No milk"], ["Latte glacé"], ["Americano glacé", "No milk"], ["Espresso tonic", "No milk"], "Frappé", "Café vietnamien"],
  Sweet: [["Mocha", "Chocolate"], "Café viennois", "Affogato", "Café gourmand"],
};

/** Font Awesome names, as the app's attribute icons. */
const ATTRIBUTES: { type: "location" | "drink"; name: string; icon: string; description: string }[] = [
  { type: "location", name: "Specialty coffee", icon: "star", description: "Beans chosen with care, and it shows." },
  { type: "location", name: "Filter coffee", icon: "droplet", description: "Made drop by drop, by the cup or the pot." },
  { type: "location", name: "Roasts its own", icon: "fire", description: "The beans are roasted here." },
  { type: "location", name: "Beans to take home", icon: "bag-shopping", description: "Sells coffee by the bag." },
  { type: "location", name: "Plant milk", icon: "seedling", description: "Oat, soy or almond milk." },
  { type: "location", name: "Takeaway", icon: "takeaway", description: "Coffee to go." },
  { type: "location", name: "Pastries", icon: "cookie-bite", description: "Something sweet with your coffee." },
  { type: "location", name: "Food", icon: "utensils", description: "Serves food." },
  { type: "location", name: "Brunch", icon: "egg", description: "Brunch, some days at least." },
  { type: "location", name: "Workshops", icon: "palette", description: "Classes or workshops, now and then." },
  { type: "location", name: "Terrace", icon: "umbrella-beach", description: "Seats outside." },
  { type: "location", name: "Wi-Fi", icon: "wifi", description: "Free Wi-Fi for customers." },
  { type: "location", name: "Laptop friendly", icon: "laptop", description: "You can settle in and work." },
  { type: "location", name: "Power sockets", icon: "plug", description: "Somewhere to charge your phone." },
  { type: "location", name: "Air conditioning", icon: "snowflake", description: "Cool inside in summer." },
  { type: "location", name: "Dog friendly", icon: "dog", description: "Dogs welcome." },
  { type: "location", name: "Board games", icon: "dice", description: "Games to borrow." },
  { type: "location", name: "Cash only", icon: "money-bill-wave", description: "Doesn't take cards." },
  { type: "location", name: "Wheelchair access", icon: "wheelchair", description: "Step-free entrance." },
  { type: "location", name: "All-gender toilet", icon: "toilet", description: "One toilet for everyone." },
  { type: "location", name: "Accessible toilet", icon: "restroom", description: "Room for a wheelchair." },
  { type: "drink", name: "Decaf", icon: "moon", description: "Hardly any caffeine." },
  { type: "drink", name: "No milk", icon: "droplet", description: "Made without milk." },
  { type: "drink", name: "Chocolate", icon: "cookie", description: "With chocolate in it." },
];

/** The kinds, the labels, Home, Work and Away, and the coffees. Only adds what's missing: corrections made in the app stay. */
export const all = internalMutation({
  args: {},
  handler: async (ctx) => {
    let added = 0;
    const fill = async (table: "drinkTypes" | "locationTypes", rows: [string, string][]) => {
      const had = new Set((await ctx.db.query(table).take(100)).map((t) => t.name));
      for (const [name, nameFr] of rows) if (!had.has(name)) { await ctx.db.insert(table, { num: await nextNum(ctx, table), name, nameFr }); added++; }
    };
    await fill("drinkTypes", DRINK_TYPES);
    await fill("locationTypes", LOCATION_TYPES);
    const labels = new Map((await ctx.db.query("attributes").take(200)).map((a) => [a.name, a]));
    for (const a of ATTRIBUTES) {
      const has = labels.get(a.name);
      if (!has) { await ctx.db.insert("attributes", { num: await nextNum(ctx, "attributes"), ...a }); added++; }
      else if (has.icon !== a.icon) await ctx.db.patch("attributes", has._id, { icon: a.icon }); // nobody can change it in the app
    }

    // The special places every visit can use: always these numbers (src/shared/constants/Data.ts).
    for (const [special, name] of [["home", "Home"], ["away", "Away"], ["work", "Work"]] as const) {
      const has = await ctx.db.query("locations").withIndex("by_special", (q) => q.eq("special", special)).first();
      if (has) { if (has.name !== name) await ctx.db.patch("locations", has._id, { name }); continue; }
      await ctx.db.insert("locations", { num: special === "work" ? 1_000_000 : await nextNum(ctx, "locations"), name, special, attributeIds: [], favouriteCount: 0 });
      added++;
    }

    const types = new Map((await ctx.db.query("drinkTypes").take(100)).map((t) => [t.name, t._id]));
    const traits = new Map((await ctx.db.query("attributes").take(200)).filter((a) => a.type === "drink").map((a) => [a.name, a._id]));
    const coffees = new Set((await ctx.db.query("drinks").take(1000)).map((d) => d.name.toLowerCase()));
    for (const [type, rows] of Object.entries(COFFEES)) for (const row of rows) {
      const [name, ...has] = [row].flat();
      if (coffees.has(name.toLowerCase())) continue;
      const attributeIds = [...has, ...(type === "Black" || type === "Filter coffee" ? ["No milk"] : [])].flatMap((x) => traits.get(x) ?? []);
      await ctx.db.insert("drinks", { num: await nextNum(ctx, "drinks"), name, typeId: types.get(type), attributeIds, favouriteCount: 0 });
      added++;
    }
    return added ? `${added} rows added.` : "All there already.";
  },
});

/**
 * Adds the cafés of convex/data/marseille-cafes.json (© OpenStreetMap contributors, ODbL; refresh it with
 * `node scripts/osm-cafes.mjs`) that aren't here yet, and fills what's empty in the others. What's already there stays as
 * it is, so it's safe on the live database.
 *
 *   npx convex run seed:cafes
 *   npx convex run seed:cafes '{"labels":true}'   # also gives known cafés the labels they lack, even one a member took off
 *   npx convex run seed:cafes '{"only":"coila/pause"}'   # that one café and nothing else (one just added to BY_HAND)
 */
export const cafes = internalMutation({
  args: { labels: v.optional(v.boolean()), only: v.optional(v.string()) },
  handler: async (ctx, { labels, only }) => {
    const types = new Map((await ctx.db.query("locationTypes").take(100)).map((ty) => [ty.name, ty._id]));
    const amenities = new Map((await ctx.db.query("attributes").take(200)).filter((a) => a.type === "location").map((a) => [a.name, a._id]));
    if (!types.size) throw new Error("No kinds of place yet: run seed:all first.");
    type Cafe = { osmId: string; name: string; address?: string; postcode?: string; lat: number; lng: number; type: string; attrs: string[]; website?: string; phone?: string; instagram?: string; hours: { days: number[]; open: string; close: string }[] };
    let added = 0, filled = 0, hours = 0;
    const list = (cafesData.cafes as Cafe[]).filter((c) => !only || c.osmId === only);
    if (only && !list.length) throw new Error(`No café ${only} in marseille-cafes.json.`);
    for (const c of list) {
      const attributeIds = c.attrs.flatMap((a) => amenities.get(a) ?? []);
      const has = await ctx.db.query("locations").withIndex("by_osm", (q) => q.eq("osmId", c.osmId)).unique();
      let locationId: Id<"locations">;
      if (has) {
        locationId = has._id;
        const patch: Partial<Doc<"locations">> = {};
        for (const f of ["address", "postcode", "phone", "website", "instagram"] as const) if (!has[f] && c[f]) patch[f] = c[f];
        const lacks = attributeIds.filter((a) => !has.attributeIds.includes(a));
        if (lacks.length && (labels || !has.attributeIds.length)) patch.attributeIds = [...has.attributeIds, ...lacks];
        if (Object.keys(patch).length) { await ctx.db.patch("locations", locationId, patch); filled++; }
        if (await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", locationId)).first()) continue;
      } else {
        locationId = await ctx.db.insert("locations", {
          num: await nextNum(ctx, "locations"), name: c.name, address: c.address, city: "Marseille", postcode: c.postcode, latitude: c.lat, longitude: c.lng,
          typeId: types.get(c.type) ?? types.get("Café"), website: c.website, phone: c.phone, instagram: c.instagram, attributeIds, favouriteCount: 0, osmId: c.osmId,
        });
        added++;
      }
      for (const h of c.hours) {
        await ctx.db.insert("openingHours", { num: await nextNum(ctx, "openingHours"), locationId, days: h.days, openTime: h.open, closeTime: h.close });
        hours++;
      }
    }
    return `Cafés: ${added} added, ${filled} filled in, ${hours} opening-hour rows.`;
  },
});

/**
 * Deletes the made-up "Test …" places and drinks from older seeds, with everything that
 * points at them: visits there (and their drinks and company), drinks logged of them,
 * likes, dislikes, hours and crawl stops. Local data only.
 *
 *   npx convex run seed:removeTestData
 */
export const removeTestData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const isTest = (name: string) => /^Test /.test(name);
    const places = (await ctx.db.query("locations").take(5000)).filter((l) => !l.special && isTest(l.name));
    const drinkRows = (await ctx.db.query("drinks").take(5000)).filter((d) => isTest(d.name));
    const placeIds = new Set<string>(places.map((l) => l._id));
    const drinkIds = new Set<string>(drinkRows.map((d) => d._id));
    const n = { places: places.length, drinks: drinkRows.length, visits: 0, drinksLogged: 0, other: 0 };

    const dropVisitDrink = async (vdId: Id<"visitDrinks">) => {
      await ctx.db.delete("visitDrinks", vdId); n.drinksLogged++;
    };

    for (const l of places) {
      for (const visit of await ctx.db.query("visits").withIndex("by_location_time", (q) => q.eq("locationId", l._id)).take(5000)) {
        for (const vd of await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", visit._id)).take(500)) await dropVisitDrink(vd._id);
        for (const a of await ctx.db.query("visitAttendees").withIndex("by_visit", (q) => q.eq("visitId", visit._id)).take(500)) { await ctx.db.delete("visitAttendees", a._id); n.other++; }
        await ctx.db.delete("visits", visit._id); n.visits++;
      }
      for (const h of await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(500)) { await ctx.db.delete("openingHours", h._id); n.other++; }
      for (const f of await ctx.db.query("favouriteLocations").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(5000)) { await ctx.db.delete("favouriteLocations", f._id); n.other++; }
    }
    for (const dl of (await ctx.db.query("dislikedLocations").take(10000)).filter((x) => placeIds.has(x.locationId))) { await ctx.db.delete("dislikedLocations", dl._id); n.other++; }

    for (const d of drinkRows) {
      for (const vd of await ctx.db.query("visitDrinks").withIndex("by_drink_time", (q) => q.eq("drinkId", d._id)).take(5000)) await dropVisitDrink(vd._id);
      for (const f of await ctx.db.query("tastes").withIndex("by_drink", (q) => q.eq("drinkId", d._id)).take(5000)) { await ctx.db.delete("tastes", f._id); n.other++; }
    }

    for (const c of await ctx.db.query("crawls").take(5000)) {
      const kept = c.locationIds.filter((id) => !placeIds.has(id));
      if (kept.length !== c.locationIds.length) { await ctx.db.patch("crawls", c._id, { locationIds: kept }); n.other++; }
    }
    for (const uc of await ctx.db.query("userCrawls").take(10000)) {
      const completedIds = uc.completedIds.filter((id) => !placeIds.has(id));
      const skippedIds = uc.skippedIds.filter((id) => !placeIds.has(id));
      if (completedIds.length !== uc.completedIds.length || skippedIds.length !== uc.skippedIds.length) { await ctx.db.patch("userCrawls", uc._id, { completedIds, skippedIds }); n.other++; }
    }

    for (const [kind, rows] of [["place", places], ["drink", drinkRows]] as const) {
      for (const r of rows) for (const e of await ctx.db.query("edits").withIndex("by_target", (q) => q.eq("kind", kind).eq("num", r.num)).take(500)) { await ctx.db.delete("edits", e._id); n.other++; }
    }
    for (const l of places) await ctx.db.delete("locations", l._id);
    for (const d of drinkRows) await ctx.db.delete("drinks", d._id);
    return `Removed ${n.places} places, ${n.drinks} drinks, ${n.visits} visits, ${n.drinksLogged} logged drinks, ${n.other} other rows.`;
  },
});

/**
 * Deletes the throwaway accounts the smoke test and the run-coila driver sign up
 * (usernames smoke<digits> and drv<digits>), with everything they logged, so they
 * stop filling "Suggested users". `only` deletes just that one username (the smoke
 * test passes its own at the end). Local backend only: the accounts' sign-in records
 * stay in the auth component, which has no delete; nobody signs in with them again.
 *   npx convex run seed:removeTestUsers
 *   npx convex run seed:removeTestUsers '{"fake":true}'    # the people from seed:fakeUsers
 */
export const removeTestUsers = internalMutation({
  args: { only: v.optional(v.string()), fake: v.optional(v.boolean()) },
  handler: async (ctx, { only, fake }) => {
    const isTest = (u?: string) => (fake ? FAKE_USERS.some((f) => f.username === u) : only ? u === only : /^(smoke|drv)\d+$/.test(u ?? ""));
    const people = (await ctx.db.query("users").take(5000)).filter((u) => isTest(u.username));
    const gone = new Set<string>(people.map((u) => u._id));
    const count: Record<string, number> = {};
    const del = async (table: any, id: any) => { await ctx.db.delete(table, id); count[table] = (count[table] ?? 0) + 1; };
    for (const u of people) {
      for (const table of ["tastes", "favouriteLocations", "dislikedLocations", "beenLocations", "favouriteCrawls", "userCrawls", "friendGroups"] as const) {
        for (const row of await ctx.db.query(table).withIndex("by_user", (q: any) => q.eq("userId", u._id)).take(1000)) await del(table, row._id);
      }
      for (const row of await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", u._id)).take(1000)) await del("friends", row._id);
      for (const row of await ctx.db.query("friends").withIndex("by_friend", (q) => q.eq("friendId", u._id)).take(1000)) await del("friends", row._id);
      for (const row of await ctx.db.query("cheers").withIndex("by_user", (q) => q.eq("userId", u._id)).take(1000)) await del("cheers", row._id);
      for (const row of await ctx.db.query("cheers").withIndex("by_friend", (q) => q.eq("friendId", u._id)).take(1000)) await del("cheers", row._id);
      for (const row of await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", u._id)).take(1000)) await del("notifications", row._id);
      for (const row of await ctx.db.query("pushDevices").withIndex("by_user", (q) => q.eq("userId", u._id)).take(100)) await del("pushDevices", row._id);
      for (const row of await ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", u._id)).take(1000)) await del("outings", row._id);
      for (const row of await ctx.db.query("outings").withIndex("by_host", (q) => q.eq("hostId", u._id)).take(1000)) await del("outings", row._id);
      for (const row of await ctx.db.query("edits").withIndex("by_user", (q) => q.eq("userId", u._id)).take(1000)) await del("edits", row._id);
      for (const row of await ctx.db.query("visitAttendees").withIndex("by_user", (q) => q.eq("userId", u._id)).take(1000)) await del("visitAttendees", row._id);
      for (const visit of await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", u._id)).take(1000)) {
        for (const row of await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", visit._id)).take(1000)) { await del("visitDrinks", row._id); }
        for (const row of await ctx.db.query("visitAttendees").withIndex("by_visit", (q) => q.eq("visitId", visit._id)).take(1000)) await del("visitAttendees", row._id);
        await del("visits", visit._id);
      }
      for (const crawl of await ctx.db.query("crawls").withIndex("by_creator", (q) => q.eq("creatorId", u._id)).take(1000)) await ctx.db.patch("crawls", crawl._id, { creatorId: undefined });
      for (const row of await ctx.db.query("users").withIndex("by_invited_by", (q) => q.eq("invitedBy", u._id)).take(1000)) await ctx.db.patch("users", row._id, { invitedBy: undefined });
      if (u.imageId) await ctx.storage.delete(u.imageId);
    }
    // Other people's rows that list them.
    if (gone.size) {
      const keep = (ids: string[]) => ids.filter((id) => !gone.has(id));
      for (const table of ["visits", "userCrawls"] as const) {
        for (const row of await ctx.db.query(table).take(10000)) {
          if (row.attendeeIds.some((id) => gone.has(id))) await ctx.db.patch(table, row._id, { attendeeIds: keep(row.attendeeIds) as any });
        }
      }
      for (const row of await ctx.db.query("friendGroups").take(10000)) {
        if (row.friendIds.some((id) => gone.has(id))) await ctx.db.patch("friendGroups", row._id, { friendIds: keep(row.friendIds) as any });
      }
    }
    for (const u of people) await ctx.db.delete("users", u._id);
    const rows = Object.entries(count).map(([k, n]) => `${n} ${k}`).join(", ");
    return `Removed ${people.length} test accounts${rows ? ` (${rows})` : ""}.`;
  },
});

const FAKE_USERS = [
  { username: "lea.mrs", firstName: "Léa", lastName: "Martin", dob: "1994-03-12", likes: ["Noisette", "Flat white"] },
  { username: "karim13", firstName: "Karim", lastName: "Benali", dob: "1990-11-02", likes: ["Espresso", "Allongé"] },
  { username: "jo_ristretto", firstName: "Joseph", lastName: "Rossi", dob: "1985-07-21", likes: ["Ristretto", "Espresso"] },
  { username: "ines.v60", firstName: "Inès", lastName: "Garcia", dob: "1997-01-30", likes: ["V60", "Café filtre", "Cold brew"] },
  { username: "sam_flat", firstName: "Sam", lastName: "Walker", dob: "1992-09-08", likes: ["Flat white", "Americano"] },
  { username: "manon.creme", firstName: "Manon", lastName: "Dubois", dob: "1996-05-17", likes: ["Café crème", "Cappuccino"] },
  { username: "yanis_vp", firstName: "Yanis", lastName: "Haddad", dob: "1998-10-04", likes: ["Latte glacé", "Frappé"] },
  { username: "chloe.mousse", firstName: "Chloé", lastName: "Fabre", dob: "1993-12-21", likes: ["Cappuccino", "Latte macchiato"] },
  { username: "nico_mocha", firstName: "Nicolas", lastName: "Perez", dob: "1988-02-09", likes: ["Mocha", "Café viennois"] },
  { username: "fatou.d", firstName: "Fatou", lastName: "Diallo", dob: "1995-08-28", likes: ["Latte", "Café au lait"] },
  { username: "hugo_double", firstName: "Hugo", lastName: "Lefèvre", dob: "1991-04-15", likes: ["Double espresso", "Cortado"] },
  { username: "camille.deca", firstName: "Camille", lastName: "Roux", dob: "1987-09-30", likes: ["Déca"] },
  { username: "theo.panier", firstName: "Théo", lastName: "Marchetti", dob: "1999-06-11", likes: ["Cortado", "Espresso"] },
  { username: "sofia_tonic", firstName: "Sofia", lastName: "Nunes", dob: "1994-01-23", likes: ["Espresso tonic"] },
  { username: "max.joliette", firstName: "Maxime", lastName: "Olivier", dob: "1989-11-19", likes: ["Café gourmand", "Affogato"] },
];

/**
 * Fifteen made-up people with a month of visits to cafés around the Vieux-Port, for trying the app: a few are out right
 * now, the others were earlier today or yesterday. Dev backends only. `buddyOf` makes them buddies with that username,
 * both ways. No notifications are sent. Those already there are left alone; to bring them up to now, remove them (see
 * removeTestUsers) and run it again.
 *   npx convex run seed:fakeUsers '{"buddyOf":"…"}'
 */
export const fakeUsers = internalMutation({
  args: { buddyOf: v.optional(v.string()) },
  handler: async (ctx, { buddyOf }) => {
    if (env.DEV_EMAIL_INBOX !== "1") throw new Error("Made-up people are for dev backends only.");
    const byName = (username: string) => ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", username)).first();
    const there = await Promise.all(FAKE_USERS.map((f) => byName(f.username)));
    if (there.every(Boolean)) return "They're all there already.";
    const buddy = buddyOf ? await byName(buddyOf) : null;
    if (buddyOf && !buddy) throw new Error(`No user @${buddyOf}.`);

    const far = (l: { latitude?: number; longitude?: number }) => Math.hypot(l.latitude! - 43.2951, (l.longitude! - 5.3743) * 0.73);
    const spots = (await ctx.db.query("locations").take(5000)).filter((l) => l.osmId && l.latitude !== undefined && l.longitude !== undefined).sort((a, b) => far(a) - far(b)).slice(0, 16);
    const drinkOf = new Map((await ctx.db.query("drinks").take(5000)).map((d) => [d.name, d]));
    if (!spots.length) throw new Error("No cafés yet: run seed:cafes first.");

    const MIN = 60_000, HOUR = 60 * MIN, now = Date.now();
    const num = Math.max(0, ...(await ctx.db.query("users").take(5000)).map((u) => u.userNumber ?? 0));
    const ids: Id<"users">[] = [];
    const added = new Set<Id<"users">>();
    for (const [i, { likes: _l, ...who }] of FAKE_USERS.entries()) {
      const id = there[i]?._id ?? await ctx.db.insert("users", { ...who, language: "fr", city: "mrs", userNumber: num + added.size + 1 });
      if (!there[i]) added.add(id);
      ids.push(id);
    }
    // All buddies with each other; those already there have each other.
    for (const id of ids) {
      for (const other of ids) if (other !== id && (added.has(id) || added.has(other))) await ctx.db.insert("friends", { userId: id, friendId: other });
      if (buddy && added.has(id)) {
        await ctx.db.insert("friends", { userId: id, friendId: buddy._id });
        await ctx.db.insert("friends", { userId: buddy._id, friendId: id });
      }
    }

    let visits = 0, logged = 0;
    const out: string[] = [];
    const visit = async (i: number, bar: number, start: number, rounds: number, open: boolean, withWho?: number) => {
      if (!added.has(ids[i])) return;
      const { likes } = FAKE_USERS[i];
      const place = spots[bar % spots.length];
      const attendeeIds = withWho === undefined ? [] : [ids[withWho]];
      const visitId = await ctx.db.insert("visits", { userId: ids[i], locationId: place._id, timestamp: start, expires: open ? expiresAfter(start) : Math.min(expiresAfter(start), start + 3 * HOUR), isPrivate: false, attendeeIds });
      for (const userId of attendeeIds) await ctx.db.insert("visitAttendees", { visitId, userId });
      visits++;
      if (open) out.push(`@${FAKE_USERS[i].username} at ${place.name}`);
      for (let n = 0; n < rounds; n++) {
        const drink = drinkOf.get(likes[(n + bar) % likes.length]);
        if (!drink) continue;
        await ctx.db.insert("visitDrinks", { visitId, userId: ids[i], locationId: place._id, drinkId: drink._id, timestamp: Math.min(now, start + (5 + n * 40) * MIN) });
        logged++;
      }
    };
    const morning = (daysAgo: number, minutes: number) => { const d = new Date(now - daysAgo * 24 * HOUR); d.setUTCHours(7, minutes, 0, 0); return d.getTime(); };
    for (let i = 0; i < ids.length; i++) {
      // Two mornings a week for four weeks, each on their own days, now and then with someone.
      for (let n = 0; n < 8; n++) await visit(i, i * 3 + n * 2, morning(2 + i % 3 + Math.floor(n * 3.5), (i * 25 + n * 17) % 120), 1 + ((i + n) % 2), false, n % 3 === 0 ? (i + 1) % ids.length : undefined);
    }
    await visit(0, 0, now - 50 * MIN, 1, true);
    await visit(3, 1, now - 95 * MIN, 2, true, 4);
    await visit(1, 2, now - 5 * HOUR, 2, false);
    await visit(2, 3, now - 7 * HOUR, 1, false);
    await visit(4, 4, morning(1, 90), 2, false, 1);
    await visit(5, 5, now - 25 * MIN, 1, true);
    await visit(10, 6, now - 70 * MIN, 2, true, 12);
    for (const i of [6, 8, 11, 13]) await visit(i, i + 2, now - (3 + i / 2) * HOUR, 2, false);
    for (const i of [7, 9, 12, 14]) await visit(i, i + 1, morning(1, i * 8), 2, false);
    return `${added.size} people, ${visits} visits, ${logged} drinks${buddy ? `, buddies with @${buddy.username}` : ""}. Out now: ${out.join(", ") || "nobody"}.`;
  },
});

/** @theo.panier is at that bar with two mates, and wants them there. */
async function wanted(ctx: MutationCtx, userId: Id<"users">, bar: Doc<"locations">) {
  const id = async (username: string) => (await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", username)).first())!._id;
  const hostId = await id("theo.panier"), attendeeIds = [await id("hugo_double"), await id("ines.v60")], now = Date.now();
  for (const [x, y] of [[userId, hostId], [hostId, userId]] as const) {
    if (!(await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", x).eq("friendId", y)).first())) await ctx.db.insert("friends", { userId: x, friendId: y });
  }
  const visitId = await ctx.db.insert("visits", { userId: hostId, locationId: bar._id, timestamp: now, expires: expiresAfter(now), isPrivate: false, attendeeIds });
  for (const u of attendeeIds) await ctx.db.insert("visitAttendees", { visitId, userId: u });
  for (const o of await ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", userId).eq("hostId", hostId)).take(10)) await ctx.db.delete("outings", o._id);
  await ctx.db.insert("outings", { userId, hostId, locationId: bar._id, status: "invited", at: now, expires: expiresAfter(now) });
}

/**
 * Just the invitation, from a made-up mate who's out with others (seed:fakeUsers first). Dev backends only.
 *   npx convex run seed:fakeInvite '{"to":"…"}'
 */
export const fakeInvite = internalMutation({
  args: { to: v.string() },
  handler: async (ctx, { to }) => {
    if (env.DEV_EMAIL_INBOX !== "1") throw new Error("Made-up invitations are for dev backends only.");
    const me = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", to)).first();
    const bar = (await ctx.db.query("locations").take(500)).filter((l) => l.osmId && !l.special)[5];
    if (!me || !bar) throw new Error("No such user, or no cafés.");
    await wanted(ctx, me._id, bar);
    await ctx.db.insert("notifications", { userId: me._id, body: "(made up)", kind: "invite", actor: "theo.panier", place: bar.name, placeNum: bar.num });
    return `@theo.panier wants @${to} at ${bar.name}.`;
  },
});

/**
 * One of the made-up friends says yes (or `no`) to an invitation, as with the real buttons. Dev backends only.
 *   npx convex run seed:fakeYes '{"who":"ines.v60","to":"…"}'
 */
export const fakeYes = internalMutation({
  args: { who: v.string(), to: v.string(), no: v.optional(v.boolean()) },
  handler: async (ctx, { who, to, no }) => {
    if (env.DEV_EMAIL_INBOX !== "1" || !FAKE_USERS.some((f) => f.username === who)) throw new Error("Made-up people on dev backends only.");
    const byName = (username: string) => ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", username)).first();
    const guest = await byName(who), host = await byName(to);
    if (!guest || !host) throw new Error("No such user.");
    const had = await ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", guest._id).eq("hostId", host._id)).first();
    const place = had && !had.left && had.expires > Date.now() ? await ctx.db.get("locations", had.locationId) : null;
    if (!had || !place) return `@${to} hasn't invited @${who}.`;
    if (no) { await ctx.db.patch("outings", had._id, { left: true }); return `@${who} said not today.`; }
    await go(ctx, guest, host._id, place, had.expires, had);
    return `@${who} is on the way to ${place.name}.`;
  },
});

/**
 * For trying the golden bean: `n` of their made-up friends (seed:fakeUsers first) count as having joined from their invite.
 * Dev backends only.
 *   npx convex run seed:fakeGuests '{"of":"…","n":4}'
 */
export const fakeGuests = internalMutation({
  args: { of: v.string(), n: v.number() },
  handler: async (ctx, { of, n }) => {
    if (env.DEV_EMAIL_INBOX !== "1") throw new Error("Made-up guests are for dev backends only.");
    const me = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", of)).first();
    if (!me) throw new Error(`No user @${of}.`);
    let done = 0;
    for (const f of await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", me._id)).take(200)) {
      const u = await ctx.db.get("users", f.friendId);
      if (done < n && u && FAKE_USERS.some((x) => x.username === u.username)) { await ctx.db.patch("users", u._id, { invitedBy: me._id }); done++; }
    }
    return `${done} friends of @${of} joined from their invite.`;
  },
});

/**
 * For trying the review screen, beans and notifications: suggestions from the made-up people (seed:fakeUsers first), and
 * for `to`, notifications, the golden bean among them. Dev backends only. What they add is named "Test …": seed:removeTestData clears
 * it. `remove` takes back the rest, except what was approved, which has changed the places for good.
 *   npx convex run seed:fakeReview '{"to":"…"}'
 */
export const fakeReview = internalMutation({
  args: { to: v.string(), remove: v.optional(v.boolean()) },
  handler: async (ctx, { to, remove }) => {
    if (env.DEV_EMAIL_INBOX !== "1") throw new Error("Made-up suggestions are for dev backends only.");
    const byName = (username: string) => ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", username)).first();
    const me = await byName(to);
    if (!me) throw new Error(`No user @${to}.`);
    const FAKE = "(made up)";
    if (remove) {
      const edits = (await ctx.db.query("edits").take(5000)).filter((e) => e.reason === FAKE && (e.userId === me._id || e.status === "waiting"));
      const notes = (await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", me._id)).take(5000)).filter((n) => n.body === FAKE);
      for (const e of edits) await ctx.db.delete("edits", e._id);
      for (const n of notes) await ctx.db.delete("notifications", n._id);
      const host = await byName("theo.panier");
      for (const o of host ? await ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", me._id).eq("hostId", host._id)).take(10) : []) await ctx.db.delete("outings", o._id);
      return `Removed ${edits.length} suggestions, ${notes.length} notifications.`;
    }
    const who = async (username: string) => (await byName(username)) ?? (() => { throw new Error("Run seed:fakeUsers first."); })();
    const spots = (await ctx.db.query("locations").take(5000)).filter((l) => l.osmId && !l.special && !l.instagram && !l.wifi).slice(0, 8);
    const coffees = (await ctx.db.query("drinks").take(5000)).filter((d) => !d.name.startsWith("Test ")).slice(0, 40);
    if (spots.length < 8 || coffees.length < 8) throw new Error("Not enough cafés or coffees here.");
    const MIN = 60_000, now = Date.now();
    let minutes = 200;
    const suggest = async (username: string, e: Pick<Doc<"edits">, "kind" | "num" | "added" | "changes">) =>
      await ctx.db.insert("edits", { ...e, userId: (await who(username))._id, status: "waiting", at: now - (minutes -= 20) * MIN, reason: FAKE });

    // One of each kind, from a good new café to something silly.
    const place = await nextNum(ctx, "locations"), silly = await nextNum(ctx, "locations"), drink = await nextNum(ctx, "drinks");
    const type = spots.find((l) => l.typeId)?.typeId;
    const full = await ctx.db.insert("locations", { num: place, name: "Test Café des Dockers", typeId: type, address: "12 Quai de la Joliette", postcode: "13002", city: "Marseille", latitude: 43.3045, longitude: 5.3662, website: "https://example.com", instagram: "cafedesdockers", attributeIds: spots.flatMap((l) => l.attributeIds).slice(0, 1), favouriteCount: 0 });
    await ctx.db.insert("openingHours", { num: await nextNum(ctx, "openingHours"), locationId: full, days: [2, 3, 4, 5, 6], openTime: "08:00", closeTime: "18:00" });
    await suggest("lea.mrs", { kind: "place", num: place, added: true, changes: [] });
    await ctx.db.insert("locations", { num: silly, name: "Test asdfgh lol", city: "Marseille", attributeIds: [], favouriteCount: 0 });
    await suggest("yanis_vp", { kind: "place", num: silly, added: true, changes: [] });
    await ctx.db.insert("drinks", { num: drink, name: "Test Noisette du Panier", typeId: coffees[0].typeId, attributeIds: [], favouriteCount: 0 });
    await suggest("ines.v60", { kind: "drink", num: drink, added: true, changes: [] });
    await suggest("karim13", { kind: "place", num: spots[0].num, added: false, changes: [{ field: "website", from: spots[0].website ?? null, to: "https://example.com" }] });
    await suggest("hugo_double", { kind: "place", num: spots[1].num, added: false, changes: [{ field: "instagram", from: null, to: "un.cafe.marseille" }] });
    await suggest("yanis_vp", { kind: "place", num: spots[2].num, added: false, changes: [{ field: "wifi", from: null, to: "caca boudin" }] });

    // Approved changes, and what they'd have been told.
    for (const [i, row] of [spots[4], spots[5], spots[6]].entries()) {
      await ctx.db.insert("edits", { kind: "place", num: row.num, added: false, userId: me._id, status: "approved", changes: [], at: now - (i + 2) * 1440 * MIN, reason: FAKE });
      await ctx.db.insert("notifications", { userId: me._id, body: FAKE, kind: "edit_ok", place: row.name, placeNum: row.num });
    }
    await ctx.db.insert("notifications", { userId: me._id, body: FAKE, kind: "gold" });
    const tell = (n: Omit<Doc<"notifications">, "_id" | "_creationTime" | "userId" | "body">) => ctx.db.insert("notifications", { userId: me._id, body: FAKE, ...n });
    await tell({ kind: "edit_no", place: spots[7].name, placeNum: spots[7].num, reason: "Déjà à jour" });
    await tell({ kind: "nearby", actor: "camille.deca", place: spots[4].name, placeNum: spots[4].num, drink: "Déca", metres: 200 });
    await wanted(ctx, me._id, spots[5]);
    await tell({ kind: "invite", actor: "theo.panier", place: spots[5].name, placeNum: spots[5].num });
    const sofia = await who("sofia_tonic");
    // Answering a cheers is for mates.
    for (const [x, y] of [[me._id, sofia._id], [sofia._id, me._id]] as const) {
      if (!(await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", x)).take(1000)).some((f) => f.friendId === y)) await ctx.db.insert("friends", { userId: x, friendId: y });
    }
    const raised = await ctx.db.query("cheers").withIndex("by_user", (q) => q.eq("userId", sofia._id).eq("friendId", me._id)).unique();
    if (raised) await ctx.db.patch("cheers", raised._id, { at: now }); else await ctx.db.insert("cheers", { userId: sofia._id, friendId: me._id, at: now });
    await tell({ kind: "cheers", actor: "sofia_tonic" });
    // The last one the real way: it also goes to their phone, if it gets notifications.
    await notify(ctx, { userId: me._id, body: FAKE, kind: "review", actor: "sam_flat", place: spots[3].name, placeNum: spots[3].num });
    return `6 suggestions to review, 3 approved ones and 9 notifications for @${to}.`;
  },
});

/**
 * For trying Settings, Coilà beans: three of the made-up people (seed:fakeUsers) have enough approved changes and wait for an answer,
 * one has the bean. The admins get the notifications. Dev backends only.
 *   npx convex run seed:fakeEditors
 *   npx convex run seed:fakeEditors '{"remove":true}'
 */
export const fakeEditors = internalMutation({
  args: { remove: v.optional(v.boolean()) },
  handler: async (ctx, { remove }) => {
    if (env.DEV_EMAIL_INBOX !== "1") throw new Error("Made-up people are for dev backends only.");
    const FAKE = "(made up editor)", MIN = 60_000, now = Date.now();
    const PEOPLE = [
      { username: "ines.v60", state: "asked", changes: 10 },
      { username: "karim13", state: "asked", changes: 11 },
      { username: "camille.deca", state: "asked", changes: 14 },
      { username: "theo.panier", state: "yes", changes: 12 },
    ] as const;
    const spots = (await ctx.db.query("locations").take(200)).filter((l) => !l.special && !l.name.startsWith("Test ")).slice(0, 12);
    const coffees = (await ctx.db.query("drinks").take(200)).filter((d) => !d.name.startsWith("Test ")).slice(0, 12);
    if (spots.length < 12 || coffees.length < 12) throw new Error("Not enough cafés or coffees here.");
    const admins = await ctx.db.query("users").withIndex("by_admin", (q) => q.eq("isAdmin", true)).take(20);
    for (const p of PEOPLE) {
      const u = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", p.username)).first();
      if (!u) throw new Error("Run seed:fakeUsers first.");
      // From the start each time, so running it again changes nothing.
      for (const x of await ctx.db.query("edits").withIndex("by_user", (q) => q.eq("userId", u._id).eq("status", "approved")).take(1000)) if (x.reason === FAKE) await ctx.db.delete("edits", x._id);
      for (const who of [u, ...admins]) for (const n of await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", who._id)).order("desc").take(1000)) {
        if (n.body === FAKE && (who._id === u._id || n.actor === p.username)) await ctx.db.delete("notifications", n._id);
      }
      await ctx.db.patch("users", u._id, { editor: remove ? undefined : p.state });
      if (remove) continue;
      for (let i = 0; i < p.changes; i++) {
        const drink = i % 3 === 1;
        await ctx.db.insert("edits", { kind: drink ? "drink" : "place", num: (drink ? coffees : spots)[i % 12].num, added: false, userId: u._id, status: "approved", changes: [], at: now - (i + 1) * 1440 * MIN, reason: FAKE });
      }
      if (p.state === "asked") for (const admin of admins) await notify(ctx, { userId: admin._id, kind: "editor_ask", actor: p.username, body: FAKE });
    }
    return remove ? "Removed." : `${PEOPLE.filter((p) => p.state === "asked").length} people with ${EDITOR_CHANGES} approved changes or more to decide on, 1 with the Coilà bean.`;
  },
});
