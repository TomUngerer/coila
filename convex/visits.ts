/**
 * Visits (check-ins), the drinks logged on them and their attendees:
 * api/visits, api/visit_drinks and api/visits/visit_stats in the app.
 */
import { arrived, joined } from "./outings";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getMember, requireMember } from "./lib/auth";
import { drinkShape } from "./catalog";
import { locationShape } from "./places";
import { beanFor, hasCoilaCap } from "./lib/caps";
import { areBuddies, viewer } from "./lib/buddies";
import { notify } from "./lib/notify";
import { byNum, iso, mustNum, parseTime } from "./lib/ids";

/** When a day starts, in Paris: 4 AM, so an early coffee is today's (src/shared/helpers/night.ts says the same). */
const DAY_STARTS = 4;

/** The next 4 AM after `t` (calculateExpireTime), in Paris. */
export function expiresAfter(t: number) {
  const d = new Date(t);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === "hour")!.value);
  const hours = hour < DAY_STARTS ? DAY_STARTS - hour : 24 + DAY_STARTS - hour;
  const next = new Date(t + hours * 3600_000);
  next.setUTCMinutes(0, 0, 0);
  return next.getTime();
}

const OUT_MS = 60 * 60_000;

/**
 * Still there, as far as anyone can tell: checked in, or logged a drink there, within the hour. People rarely say when
 * they leave, and a visit itself stays open until 4 AM so that its owner can go on adding to it.
 */
export async function stillOut(ctx: QueryCtx, visit: Doc<"visits">, now: number) {
  if (visit.expires <= now) return false;
  if (visit.timestamp > now - OUT_MS) return true;
  const drink = await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", visit._id)).order("desc").first();
  return !!drink && drink.timestamp > now - OUT_MS;
}

type Viewer = Awaited<ReturnType<typeof viewer>>;

/** `label`: what they call somewhere that isn't on the map ("Cinema"). */
const placeOf = (visit: Doc<"visits">, place: Doc<"locations"> | null) => ({
  id: place?.num ?? 0,
  name: place?.name ?? "Unknown place",
  ...(visit.where && place?.special === "away" ? { label: visit.where } : {}),
});

const WHERE_MAX = 40;
const cleanWhere = (s: string | undefined) => s?.replace(/\s+/g, " ").trim().slice(0, WHERE_MAX) || undefined;

async function visitShape(ctx: QueryCtx, visit: Doc<"visits">, who: Viewer) {
  const location = await ctx.db.get("locations", visit.locationId);
  const rows = await ctx.db
    .query("visitDrinks")
    .withIndex("by_visit", (q) => q.eq("visitId", visit._id))
    .take(500);
  const drinks = [];
  for (const r of rows) {
    const d = await ctx.db.get("drinks", r.drinkId);
    drinks.push({
      id: r._id,
      drink_id: d?.num ?? 0,
      name: d?.name ?? "Unknown drink",
      timestamp: iso(r.timestamp),
      to_go: !!r.toGo,
    });
  }
  return {
    id: visit._id,
    user_id: visit.userId,
    timestamp: iso(visit.timestamp),
    expires: iso(visit.expires),
    attendees: (await who.company(visit)) as string[],
    drinks,
    location: placeOf(visit, location),
    is_private: visit.isPrivate,
    totalDrinks: drinks.length,
  };
}

export const visit = query({
  args: { id: v.union(v.id("visits"), v.null()) },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    if (!args.id) return null;
    const visitRow = await ctx.db.get("visits", args.id);
    if (!visitRow || !(await who.sees(visitRow))) return null;
    return await visitShape(ctx, visitRow, who);
  },
});

/** useUserVisitListByPeriod: visits between two instants, oldest first. */
export const visitsByPeriod = query({
  args: { userId: v.union(v.id("users"), v.null()), start: v.number(), end: v.number() },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    if (!args.userId) return { visits: [], totalDrinks: 0 };
    const rows = await ctx.db
      .query("visits")
      .withIndex("by_user_time", (q) => q.eq("userId", args.userId!).gte("timestamp", args.start).lte("timestamp", args.end))
      .take(500);
    const visits = [];
    for (const r of rows) if (await who.sees(r)) visits.push(await visitShape(ctx, r, who));
    return { visits, totalDrinks: visits.reduce((n, vis) => n + vis.drinks.length, 0) };
  },
});

/** How many days you'd been out before this one: 0, 1, or 2 for "more". For the greeting on Today. Only ever your own. */
export const daysOutBefore = query({
  args: { before: v.number() },
  returns: v.number(),
  handler: async (ctx, { before }) => {
    const me = await getMember(ctx);
    if (!me) return 0;
    const lastBefore = (t: number) =>
      ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", me._id).lt("timestamp", t)).order("desc").first();
    const last = await lastBefore(before);
    if (!last) return 0;
    // That visit's day began at 4, a day before the 4 o'clock that ends it.
    return (await lastBefore(expiresAfter(last.timestamp) - 24 * 3600_000)) ? 2 : 1;
  },
});

export const latestVisit = query({
  args: { userId: v.union(v.id("users"), v.null()) },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    if (!args.userId) return null;
    const rows = await ctx.db
      .query("visits")
      .withIndex("by_user_time", (q) => q.eq("userId", args.userId!))
      .order("desc")
      .take(20);
    for (const r of rows) {
      const l = await ctx.db.get("locations", r.locationId);
      if (l?.special === "home" || l?.special === "work") continue;
      if (!(await who.sees(r))) continue;
      return await visitShape(ctx, r, who);
    }
    return null;
  },
});

/** The visit still running (it expires at the next 4 AM). `now` comes from the client. */
export const currentVisit = query({
  args: { userId: v.union(v.id("users"), v.null()), now: v.number() },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    if (!args.userId) return null;
    const r = await ctx.db
      .query("visits")
      .withIndex("by_user_time", (q) => q.eq("userId", args.userId!))
      .order("desc")
      .first();
    if (!r || r.expires <= args.now || !(await who.sees(r))) return null;
    return await visitShape(ctx, r, who);
  },
});

/** So many coffees back at most, in each situation, and at least so many of the same one: before that it's not a habit. */
const USUAL_OF = 20, USUAL_FROM = 2;

/** What you usually have, only ever your own: the regular you chose, or else what you log most, at home, at work, sitting in at a café, and to go. The most frequent lately, the latest of them when it's a tie. */
export const usuals = query({
  args: { language: v.optional(v.string()) },
  handler: async (ctx, { language }) => {
    const me = await getMember(ctx);
    const lists: Record<"home" | "work" | "sit" | "go", Id<"drinks">[]> = { home: [], work: [], sit: [], go: [] };
    const special = new Map<Id<"locations">, string | undefined>();
    for (const r of me ? await ctx.db.query("visitDrinks").withIndex("by_user_time", (q) => q.eq("userId", me._id)).order("desc").take(300) : []) {
      if (!special.has(r.locationId)) special.set(r.locationId, (await ctx.db.get("locations", r.locationId))?.special);
      const at = special.get(r.locationId);
      if (at === "away") continue;
      const list = lists[at === "home" || at === "work" ? at : r.toGo ? "go" : "sit"];
      if (list.length < USUAL_OF) list.push(r.drinkId);
    }
    const usual = async (list: Id<"drinks">[]) => {
      const n = new Map<Id<"drinks">, number>();
      for (const id of list) n.set(id, (n.get(id) ?? 0) + 1);
      // Newest first already, and the sort keeps that order between equals.
      const [best] = [...n].sort((a, b) => b[1] - a[1]);
      const d = best && best[1] >= USUAL_FROM ? await ctx.db.get("drinks", best[0]) : null;
      return d ? await drinkShape(ctx, d, language) : null;
    };
    // What you chose comes before what you log most.
    const chosen: Record<"home" | "sit" | "go", number | null> = { home: null, sit: null, go: null };
    const say = async (when: keyof typeof chosen) => {
      const id = me?.regulars?.[when];
      if (id === null) return null; // they said it isn't
      const d = id ? await ctx.db.get("drinks", id) : null;
      if (!d) return await usual(lists[when]);
      chosen[when] = d.num;
      return await drinkShape(ctx, d, language);
    };
    return { home: await say("home"), work: await usual(lists.work), sit: await say("sit"), go: await say("go"), chosen };
  },
});

/** Choose your regular at home, sitting in or to go: it takes the place of the one before. Null: none, whatever you log most. */
export const setRegular = mutation({
  args: { when: v.union(v.literal("home"), v.literal("sit"), v.literal("go")), drink: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { when, drink }) => {
    const me = await requireMember(ctx);
    await ctx.db.patch("users", me._id, { regulars: { ...me.regulars, [when]: drink === null ? null : (await mustNum(ctx, "drinks", drink))._id } });
    return null;
  },
});

async function ownVisit(ctx: QueryCtx, id: Id<"visits">) {
  const me = await requireMember(ctx);
  const visitRow = await ctx.db.get("visits", id);
  if (!visitRow || visitRow.userId !== me._id) throw new ConvexError({ code: "NOT_FOUND", message: "That visit isn't yours." });
  return { me, visit: visitRow };
}

async function setAttendees(ctx: MutationCtx, visitId: Id<"visits">, ids: Id<"users">[]) {
  const old = await ctx.db.query("visitAttendees").withIndex("by_visit", (q) => q.eq("visitId", visitId)).take(100);
  for (const o of old) await ctx.db.delete("visitAttendees", o._id);
  for (const u of ids) await ctx.db.insert("visitAttendees", { visitId, userId: u });
  // Tell the people newly added that they're on this visit (not for private visits).
  const visitRow = await ctx.db.get("visits", visitId);
  if (!visitRow) return;
  // Added while you're there: they're no longer on the way, nor just invited, wherever you'd asked them to.
  if (visitRow.expires > Date.now()) for (const u of ids) {
    await arrived(ctx, u, visitRow.locationId, null);
    if (!old.some((o) => o.userId === u)) await joined(ctx, u, visitRow.userId);
  }
  const me = await ctx.db.get("users", visitRow.userId);
  if (visitRow.isPrivate || me?.ninja) return;
  const place = await ctx.db.get("locations", visitRow.locationId);
  const before = new Set(old.map((o) => o.userId));
  for (const u of ids) {
    if (before.has(u) || u === visitRow.userId) continue;
    await notify(ctx, {
      userId: u,
      body: `@${me?.username ?? "someone"} checked in with you at ${place?.name ?? "a café"}.`,
      kind: "with",
      actor: me?.username ?? undefined,
      place: place?.name ?? undefined,
      placeNum: place && !place.special ? place.num : undefined,
    });
  }
}

// ------------------------------------------------- "a buddy is drinking near you"
const NEAR_M = 1500; // within this of the place
const POS_FRESH_MS = 2 * 60 * 60_000; // a position older than this is ignored
const LOG_FRESH_MS = 30 * 60_000; // only drinks logged as they happen, not past ones

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371e3;
}

/**
 * A drink logged now at a real place: tell the people who have the drinker as a buddy
 * and are within 1.5 km (where their app last was, in the last 2 hours, or the bar they're
 * checked in at). Once per visit each; not for private visits, people already on the
 * visit, or anyone who turned the alerts off.
 */
async function notifyNearbyBuddies(ctx: MutationCtx, visitRow: Doc<"visits">, drinker: Doc<"users">, drinkName: string, timestamp: number) {
  const now = Date.now();
  if (visitRow.isPrivate || drinker.ninja || timestamp < now - LOG_FRESH_MS) return;
  const place = await ctx.db.get("locations", visitRow.locationId);
  if (!place || place.special || place.latitude == null || place.longitude == null) return;
  const at = { lat: place.latitude, lng: place.longitude };
  const along = new Set<string>(visitRow.attendeeIds);
  const fans = await ctx.db.query("friends").withIndex("by_friend", (q) => q.eq("friendId", drinker._id)).take(500);
  for (const f of fans) {
    if (f.userId === drinker._id || along.has(f.userId) || !(await areBuddies(ctx, f.userId, drinker._id))) continue;
    const them = await ctx.db.get("users", f.userId);
    if (!them || them.nearbyAlerts === false) continue;
    let metres: number | null = null;
    if (them.lastPos && now - them.lastPos.at < POS_FRESH_MS) metres = metresBetween(them.lastPos, at);
    if (metres == null || metres > NEAR_M) {
      // Or checked in at a bar nearby right now.
      const theirs = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", them._id)).order("desc").first();
      if (theirs && theirs._id !== visitRow._id && (await stillOut(ctx, theirs, now))) {
        const bar = await ctx.db.get("locations", theirs.locationId);
        if (bar && !bar.special && bar.latitude != null && bar.longitude != null) {
          const d = metresBetween({ lat: bar.latitude, lng: bar.longitude }, at);
          if (metres == null || d < metres) metres = d;
        }
      }
    }
    if (metres == null || metres > NEAR_M) continue;
    const recent = await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", them._id)).order("desc").take(50);
    if (recent.some((n) => n.kind === "nearby" && n.visitId === visitRow._id)) continue;
    const rounded = metres < 100 ? 100 : Math.round(metres / 100) * 100;
    await notify(ctx, {
      userId: them._id,
      body: `@${drinker.username ?? "someone"} is having a ${drinkName} at ${place.name}, ${rounded} m from you.`,
      kind: "nearby",
      actor: drinker.username ?? undefined,
      place: place.name,
      placeNum: place.num,
      drink: drinkName,
      metres: rounded,
      visitId: visitRow._id,
    });
  }
}

const visitInput = {
  timestamp: v.optional(v.union(v.string(), v.number())),
  location_id: v.optional(v.number()),
  expires: v.optional(v.union(v.string(), v.number())),
  is_private_session: v.optional(v.boolean()),
  attendee_ids: v.optional(v.array(v.id("users"))),
  user_id: v.optional(v.any()),
  /** Kept for "Away" only. Empty: no name. */
  where: v.optional(v.string()),
};

/** The bean this visit has just earned them, or roasted some more; null when it changed nothing (lib/caps.ts). */
async function roasted(ctx: QueryCtx, userId: Id<"users">, place: Doc<"locations">, visitId: Id<"visits">) {
  if (place.special) return null;
  const all = (await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", userId)).order("desc").take(5000)).filter((x) => x.locationId === place._id);
  const days = (rows: typeof all) => new Set(rows.map((x) => x.expires)).size;
  const now = beanFor(days(all));
  return !now || now === beanFor(days(all.filter((x) => x._id !== visitId))) ? null : { colour: now, name: place.name };
}

export const insertVisit = mutation({
  args: visitInput,
  handler: async (ctx, args) => {
    const me = await requireMember(ctx);
    const location = await mustNum(ctx, "locations", args.location_id);
    const timestamp = Math.min(parseTime(args.timestamp), Date.now() + 60_000);
    const id = await ctx.db.insert("visits", {
      userId: me._id,
      locationId: location._id,
      timestamp,
      expires: args.expires !== undefined ? parseTime(args.expires) : expiresAfter(timestamp),
      isPrivate: args.is_private_session ?? false,
      attendeeIds: args.attendee_ids ?? [],
      where: location.special === "away" ? cleanWhere(args.where) : undefined,
    });
    await setAttendees(ctx, id, args.attendee_ids ?? []);
    if (timestamp > Date.now() - 60 * 60_000) await arrived(ctx, me._id, location._id, { hidden: !!args.is_private_session || !!me.ninja, withThem: args.attendee_ids ?? [] });
    return { id, location_id: location.num, timestamp: iso(timestamp), bean: await roasted(ctx, me._id, location, id) };
  },
});

export const updateVisit = mutation({
  args: { id: v.id("visits"), ...visitInput },
  handler: async (ctx, args) => {
    const { visit: visitRow } = await ownVisit(ctx, args.id);
    const patch: Partial<Doc<"visits">> = {};
    if (args.location_id !== undefined) patch.locationId = (await mustNum(ctx, "locations", args.location_id))._id;
    if (args.timestamp !== undefined) patch.timestamp = Math.min(parseTime(args.timestamp), Date.now() + 60_000);
    if (args.expires !== undefined) patch.expires = parseTime(args.expires);
    // Moved to another day: it ends the morning after that one, or Today would still call it the current visit.
    else if (patch.timestamp !== undefined && patch.timestamp !== visitRow.timestamp) patch.expires = expiresAfter(patch.timestamp);
    if (args.is_private_session !== undefined) patch.isPrivate = args.is_private_session;
    if (args.attendee_ids !== undefined) {
      patch.attendeeIds = args.attendee_ids;
      await setAttendees(ctx, visitRow._id, args.attendee_ids);
    }
    const place = await ctx.db.get("locations", patch.locationId ?? visitRow.locationId);
    if (place?.special !== "away") patch.where = undefined;
    else if (args.where !== undefined) patch.where = cleanWhere(args.where);
    await ctx.db.patch("visits", visitRow._id, patch);
    if (patch.locationId) {
      const rows = await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", visitRow._id)).take(500);
      for (const r of rows) await ctx.db.patch("visitDrinks", r._id, { locationId: patch.locationId, toGo: place?.special ? undefined : r.toGo });
    }
    return { id: visitRow._id };
  },
});

export const deleteVisit = mutation({
  args: { id: v.id("visits") },
  handler: async (ctx, args) => {
    const { visit: visitRow } = await ownVisit(ctx, args.id);
    await deleteDrinks(ctx, visitRow._id);
    await setAttendees(ctx, visitRow._id, []);
    await ctx.db.delete("visits", visitRow._id);
    return null;
  },
});

export const updateAttendees = mutation({
  args: { visitId: v.id("visits"), newAttendeeIds: v.array(v.id("users")) },
  handler: async (ctx, args) => {
    const { visit: visitRow } = await ownVisit(ctx, args.visitId);
    await ctx.db.patch("visits", visitRow._id, { attendeeIds: args.newAttendeeIds });
    await setAttendees(ctx, visitRow._id, args.newAttendeeIds);
    return null;
  },
});

/** Only from a real place: at home or away, nobody says. */
const toGo = async (ctx: QueryCtx, visitRow: Doc<"visits">, said: boolean | undefined) =>
  (said && !(await ctx.db.get("locations", visitRow.locationId))?.special) || undefined;

export const insertVisitDrink = mutation({
  args: {
    user_visit_id: v.id("visits"),
    drink_id: v.number(),
    timestamp: v.optional(v.union(v.string(), v.number())),
    to_go: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { me, visit: visitRow } = await ownVisit(ctx, args.user_visit_id);
    const drink = await mustNum(ctx, "drinks", args.drink_id);
    const id = await ctx.db.insert("visitDrinks", {
      visitId: visitRow._id,
      userId: me._id,
      locationId: visitRow.locationId,
      drinkId: drink._id,
      // A drink can't be logged in the future; a minute of clock drift is allowed.
      timestamp: Math.min(parseTime(args.timestamp), Date.now() + 60_000),
      toGo: await toGo(ctx, visitRow, args.to_go),
    });
    await notifyNearbyBuddies(ctx, visitRow, me, drink.name, Math.min(parseTime(args.timestamp), Date.now() + 60_000));
    // Not said yet whether it's a good one here: the app asks.
    const place = await ctx.db.get("locations", visitRow.locationId);
    const rate = !place?.special && !(await ctx.db.query("tastes").withIndex("by_user", (q) => q.eq("userId", me._id).eq("drinkId", drink._id).eq("locationId", visitRow.locationId)).first());
    return { id, rate };
  },
});

/**
 * Save a visit's drinks as the edit form has them, in one transaction:
 * rows with a known id are kept or updated, new rows are added, and rows that
 * are gone are removed. If anything fails, nothing changes.
 */
export const saveVisitDrinks = mutation({
  args: {
    visitId: v.id("visits"),
    drinks: v.array(
      v.object({
        id: v.optional(v.string()),
        drink_id: v.number(),
        timestamp: v.union(v.string(), v.number()),
        to_go: v.optional(v.boolean()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const { me, visit: visitRow } = await ownVisit(ctx, args.visitId);
    const existing = await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", visitRow._id)).take(500);
    const byId = new Map(existing.map((r) => [String(r._id), r]));
    const keep = new Set<string>();
    for (const d of args.drinks) {
      const drink = await mustNum(ctx, "drinks", d.drink_id);
      const row = {
        drinkId: drink._id,
        timestamp: Math.min(parseTime(d.timestamp), Date.now() + 60_000),
        toGo: await toGo(ctx, visitRow, d.to_go),
      };
      const old = d.id ? byId.get(d.id) : undefined;
      if (old) {
        keep.add(String(old._id));
        await ctx.db.patch("visitDrinks", old._id, row);
      } else {
        await ctx.db.insert("visitDrinks", { visitId: visitRow._id, userId: me._id, locationId: visitRow.locationId, ...row });
        await notifyNearbyBuddies(ctx, visitRow, me, drink.name, row.timestamp);
      }
    }
    for (const r of existing) if (!keep.has(String(r._id))) await ctx.db.delete("visitDrinks", r._id);
    return null;
  },
});

async function deleteDrinks(ctx: MutationCtx, visitId: Id<"visits">) {
  const rows = await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", visitId)).take(500);
  for (const r of rows) await ctx.db.delete("visitDrinks", r._id);
}

export const deleteDrinksByVisit = mutation({
  args: { visitId: v.id("visits") },
  handler: async (ctx, args) => {
    const { visit: visitRow } = await ownVisit(ctx, args.visitId);
    await deleteDrinks(ctx, visitRow._id);
    return args.visitId;
  },
});

export const deleteVisitDrink = mutation({
  args: { id: v.id("visitDrinks") },
  handler: async (ctx, args) => {
    const me = await requireMember(ctx);
    const r = await ctx.db.get("visitDrinks", args.id);
    if (r && r.userId === me._id) await ctx.db.delete("visitDrinks", r._id);
    return null;
  },
});

/** Remove several logged drinks at once (a group on the Calendar): all of them, or none. */
export const deleteVisitDrinks = mutation({
  args: { visitId: v.id("visits"), ids: v.array(v.id("visitDrinks")) },
  handler: async (ctx, args) => {
    const { visit: visitRow } = await ownVisit(ctx, args.visitId);
    for (const id of args.ids.slice(0, 500)) {
      const r = await ctx.db.get("visitDrinks", id);
      if (r && r.visitId === visitRow._id) await ctx.db.delete("visitDrinks", r._id);
    }
    return null;
  },
});

/** Undo of deleteVisitDrinks: the same drinks and times, all of them or none. Nobody is told again. */
export const restoreVisitDrinks = mutation({
  args: {
    visitId: v.id("visits"),
    drinks: v.array(v.object({ drink_id: v.number(), timestamp: v.union(v.string(), v.number()), to_go: v.optional(v.boolean()) })),
  },
  handler: async (ctx, args) => {
    const { me, visit: visitRow } = await ownVisit(ctx, args.visitId);
    for (const d of args.drinks.slice(0, 500)) {
      const drink = await mustNum(ctx, "drinks", d.drink_id);
      await ctx.db.insert("visitDrinks", { visitId: visitRow._id, userId: me._id, locationId: visitRow.locationId, drinkId: drink._id, timestamp: Math.min(parseTime(d.timestamp), Date.now() + 60_000), toGo: await toGo(ctx, visitRow, d.to_go) });
    }
    return null;
  },
});

// ----------------------------------------------------------------- stats

async function statsOf(ctx: QueryCtx, visits: Doc<"visits">[]) {
  type V = { attendees: string[]; drinks: number[]; location: number; special: boolean };
  const formatted: V[] = [];
  for (const vis of visits) {
    const l = await ctx.db.get("locations", vis.locationId);
    const rows = await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", vis._id)).take(500);
    const drinks: number[] = [];
    for (const r of rows) drinks.push((await ctx.db.get("drinks", r.drinkId))?.num ?? 0);
    formatted.push({ attendees: vis.attendeeIds, drinks, location: l?.num ?? 0, special: !!l?.special });
  }
  const uniqueAttendees = new Set(formatted.flatMap((f) => f.attendees));
  const uniqueDrinks = new Set(formatted.flatMap((f) => f.drinks));
  const realVisits = formatted.filter((f) => !f.special);
  const uniqueLocations = new Set(realVisits.map((f) => f.location));
  const totalDrinks = formatted.reduce((a, f) => a + f.drinks.length, 0);
  const drinkCount = new Map<number, number>();
  const locationCount = new Map<number, number>();
  for (const f of formatted) {
    for (const d of f.drinks) drinkCount.set(d, (drinkCount.get(d) ?? 0) + 1);
    locationCount.set(f.location, (locationCount.get(f.location) ?? 0) + 1);
  }
  const consumedDrinks = [...drinkCount].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
  const visitedLocations = [...locationCount].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
  const top = (m: Map<number, number>) => {
    let best: number | null = null;
    let n = 0;
    for (const [k, c] of m) if (c > n) {
      best = k;
      n = c;
    }
    return best === null ? null : { id: String(best), name: "" };
  };
  return {
    totalAttendees: uniqueAttendees.size,
    totalDrinks,
    totalUniqueDrinks: uniqueDrinks.size,
    totalLocations: realVisits.length,
    totalUniqueLocations: uniqueLocations.size,
    totalVisits: formatted.length,
    mostFrequentLocation: top(locationCount),
    mostFrequentDrink: top(drinkCount),
    visitedLocationIds: [...uniqueLocations],
    visitedLocations,
    consumedDrinkIds: [...uniqueDrinks],
    consumedDrinks,
  };
}

async function visibleVisits(ctx: QueryCtx, userId: Id<"users">, start?: number, end?: number) {
  const who = await viewer(ctx);
  const rows = await ctx.db
    .query("visits")
    .withIndex("by_user_time", (q) => {
      const b = q.eq("userId", userId);
      return start !== undefined && end !== undefined ? b.gte("timestamp", start).lte("timestamp", end) : b;
    })
    .take(5000);
  const out = [];
  for (const r of rows) if (await who.sees(r)) out.push({ ...r, attendeeIds: await who.company(r) });
  return out;
}

export const visitStats = query({
  args: { userId: v.union(v.id("users"), v.null()) },
  handler: async (ctx, args) => (args.userId ? await statsOf(ctx, await visibleVisits(ctx, args.userId)) : await statsOf(ctx, [])),
});

export const visitStatsByPeriod = query({
  args: { userId: v.union(v.id("users"), v.null()), start: v.number(), end: v.number() },
  handler: async (ctx, args) =>
    args.userId ? await statsOf(ctx, await visibleVisits(ctx, args.userId, args.start, args.end)) : await statsOf(ctx, []),
});

/** What's behind the profile's three figures, counted as statsOf does: where you went, what you drank and who with, the most first. Only ever your own. */
export const myDetails = query({
  args: { start: v.optional(v.number()), end: v.optional(v.number()), language: v.optional(v.string()) },
  handler: async (ctx, { start, end, language }) => {
    const me = await getMember(ctx);
    const places = new Map<Id<"locations">, number>(), mates = new Map<string, number>();
    const drinks = new Map<Id<"drinks">, number>();
    for (const vis of me ? await visibleVisits(ctx, me._id, start, end) : []) {
      places.set(vis.locationId, (places.get(vis.locationId) ?? 0) + 1);
      for (const id of vis.attendeeIds) mates.set(id, (mates.get(id) ?? 0) + 1);
      for (const r of await ctx.db.query("visitDrinks").withIndex("by_visit", (q) => q.eq("visitId", vis._id)).take(500)) {
        drinks.set(r.drinkId, (drinks.get(r.drinkId) ?? 0) + 1);
      }
    }
    const out = { places: [] as any[], drinks: [] as any[], mates: [] as any[] };
    for (const [id, times] of [...places].sort((a, b) => b[1] - a[1])) {
      const l = await ctx.db.get("locations", id);
      if (l && !l.special) out.places.push({ ...(await locationShape(ctx, l, language, false)), times }); // home, work and away aren't places you went to
    }
    for (const [id, n] of [...drinks].sort((a, b) => b[1] - a[1])) {
      const d = await ctx.db.get("drinks", id);
      if (d) out.drinks.push({ ...(await drinkShape(ctx, d, language)), times: n });
    }
    for (const [id, times] of [...mates].sort((a, b) => b[1] - a[1])) {
      const u = await ctx.db.get("users", id as Id<"users">);
      if (u?.username) out.mates.push({ user_id: u._id, username: u.username, editor: hasCoilaCap(u), times });
    }
    return out;
  },
});

export const visitCount = query({
  args: { userId: v.union(v.id("users"), v.null()) },
  handler: async (ctx, args) => (args.userId ? (await visibleVisits(ctx, args.userId)).length : 0),
});

async function userMini(ctx: QueryCtx, id: Id<"users">) {
  const u = await ctx.db.get("users", id);
  return { user_id: id, username: u?.username ?? "", avatar: u?.avatarId ? (await ctx.db.get("avatars", u.avatarId))?.num ?? null : null };
}

/** useVisitListByDrink: who drank it, where, newest first. */
export const visitsByDrink = query({
  args: { drinkId: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    const d = await byNum(ctx, "drinks", args.drinkId);
    if (!d) return [];
    const rows = await ctx.db.query("visitDrinks").withIndex("by_drink_time", (q) => q.eq("drinkId", d._id)).order("desc").take(100);
    const out = [];
    for (const r of rows) {
      const vis = await ctx.db.get("visits", r.visitId);
      if (!vis || !(await who.sees(vis))) continue;
      const l = await ctx.db.get("locations", vis.locationId);
      out.push({
        id: r._id,
        timestamp: iso(r.timestamp),
        visit: { user: await userMini(ctx, vis.userId), location: { id: l?.num ?? 0, name: l?.name ?? "" } },
      });
    }
    return out;
  },
});

/** useVisitListByLocation: what people drank here, newest first. */
export const visitsByLocation = query({
  args: { locationId: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    const l = await byNum(ctx, "locations", args.locationId);
    if (!l) return [];
    const rows = await ctx.db.query("visitDrinks").withIndex("by_location_time", (q) => q.eq("locationId", l._id)).order("desc").take(100);
    const out = [];
    for (const r of rows) {
      const vis = await ctx.db.get("visits", r.visitId);
      if (!vis || !(await who.sees(vis))) continue;
      const d = await ctx.db.get("drinks", r.drinkId);
      out.push({
        id: r._id,
        timestamp: iso(r.timestamp),
        visit: { id: vis._id, user: await userMini(ctx, vis.userId) },
        drink: { id: d?.num ?? 0, name: d?.name ?? "" },
      });
    }
    return out;
  },
});

/** How busy a bar has been, for everyone: numbers only, never who. Hidden visits and ninjas aren't counted. */
export const placeTotals = query({
  args: { locationId: v.union(v.number(), v.null()) },
  returns: v.object({ visits: v.number(), visitors: v.number() }),
  handler: async (ctx, args) => {
    const l = (await getMember(ctx)) ? await byNum(ctx, "locations", args.locationId) : null;
    if (!l) return { visits: 0, visitors: 0 };
    const rows = await ctx.db.query("visitDrinks").withIndex("by_location_time", (q) => q.eq("locationId", l._id)).order("desc").take(1000);
    const visits = new Set<Id<"visits">>();
    const visitors = new Set<Id<"users">>();
    for (const r of rows) {
      if (visits.has(r.visitId)) continue;
      const vis = await ctx.db.get("visits", r.visitId);
      if (!vis || vis.isPrivate || (await ctx.db.get("users", vis.userId))?.ninja) continue;
      visits.add(vis._id);
      visitors.add(vis.userId);
    }
    return { visits: visits.size, visitors: visitors.size };
  },
});

/**
 * The Explore map's cards: the latest drink at each place, newest first, for
 * visits the caller may see. Reads the most recent drinks only, so it stays cheap.
 */
export const recentActivityByPlace = query({
  args: {},
  handler: async (ctx) => {
    const who = await viewer(ctx);
    const rows = await ctx.db.query("visitDrinks").order("desc").take(300);
    const seen = new Set<string>();
    const out = [];
    for (const r of rows) {
      const key = String(r.locationId);
      if (seen.has(key)) continue;
      const vis = await ctx.db.get("visits", r.visitId);
      if (!vis || !(await who.sees(vis))) continue;
      const place = await ctx.db.get("locations", r.locationId);
      if (!place || place.special) continue;
      seen.add(key);
      const d = await ctx.db.get("drinks", r.drinkId);
      out.push({
        id: r._id,
        timestamp: iso(r.timestamp),
        location_id: place.num,
        user: await userMini(ctx, vis.userId),
        drink: { id: d?.num ?? 0, name: d?.name ?? "" },
      });
      if (out.length >= 40) break;
    }
    return out;
  },
});

/**
 * Who is at each place, or was there last, for the Explore map's cards: someone still there first, then the latest
 * visit. Only visits the caller may see. "There" is a person's newest visit, if they checked in or drank there within the hour; `now` comes from the client.
 */
export const lastPersonByPlace = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    const who = await viewer(ctx);
    if (!who.me) return [];
    const rows = await ctx.db.query("visits").order("desc").take(200);
    const newest = new Map<Id<"users">, Id<"visits"> | undefined>();
    const best = new Map<Id<"locations">, { visit: Doc<"visits">; here: boolean }>();
    for (const r of rows) {
      if (!(await who.sees(r))) continue;
      if (!newest.has(r.userId)) {
        const last = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", r.userId)).order("desc").first();
        newest.set(r.userId, last?._id);
      }
      const here = newest.get(r.userId) === r._id && (await stillOut(ctx, r, args.now));
      const had = best.get(r.locationId);
      if (!had || (here && !had.here) || (here === had.here && r.timestamp > had.visit.timestamp)) best.set(r.locationId, { visit: r, here });
    }
    const out = [];
    for (const [locationId, { visit: r, here }] of best) {
      const [user, place] = await Promise.all([ctx.db.get("users", r.userId), ctx.db.get("locations", locationId)]);
      if (!user?.username || !place || place.special) continue;
      out.push({ location_id: place.num, username: user.username, here, since: iso(r.timestamp) });
    }
    return out;
  },
});

// ------------------------------------------------------------ friends out now

/**
 * Your buddies who are out right now: their non-private visit, if they checked in or drank there within the hour,
 * with where and since when. Newest first.
 */
export const friendsOut = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    const me = await getMember(ctx);
    if (!me) return [];
    const follows = await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", me._id)).take(200);
    const out = [];
    for (const f of follows) {
      if (!(await areBuddies(ctx, me._id, f.friendId))) continue;
      const visitRow = await ctx.db
        .query("visits")
        .withIndex("by_user_time", (q) => q.eq("userId", f.friendId))
        .order("desc")
        .first();
      if (!visitRow || visitRow.isPrivate || !(await stillOut(ctx, visitRow, args.now))) continue;
      const [user, place] = await Promise.all([ctx.db.get("users", f.friendId), ctx.db.get("locations", visitRow.locationId)]);
      // Only a real place is being out: nobody's told you're at home, at work or away.
      if (!user?.username || user.ninja || !place || place.special) continue;
      out.push({ user_id: user._id, username: user.username, name: user.firstName || `@${user.username}`, location: placeOf(visitRow, place), since: iso(visitRow.timestamp) });
    }
    return out.sort((a, b) => (a.since < b.since ? 1 : -1));
  },
});
