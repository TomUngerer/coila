/**
 * Locations and their opening hours (api/locations in the app).
 */
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getMember, requireAdmin, requireEditor } from "./lib/auth";
import { tellLive } from "./lib/notify";
import { byNum, lookUp, manyByNum, mustNum, nameIn, nextNum } from "./lib/ids";

const lang = v.optional(v.string());

export async function locationShape(ctx: QueryCtx, l: Doc<"locations">, language?: string, full = true) {
  const type = l.typeId ? await lookUp(ctx, "locationTypes", l.typeId) : null;
  const attrs = [];
  for (const a of l.attributeIds) {
    const doc = await lookUp(ctx, "attributes", a);
    if (doc) attrs.push(doc.num);
  }
  return {
    id: l.num,
    name: l.name,
    address: l.address ?? null,
    city: l.city ?? null,
    postcode: l.postcode ?? null,
    latitude: l.latitude ?? null,
    longitude: l.longitude ?? null,
    attributes: attrs,
    type: type ? { id: type.num, name: nameIn(type, language) } : null,
    favourite_count: l.favouriteCount,
    ...(full ? { wifi: l.wifi ?? null, website: l.website ?? null, instagram: l.instagram ?? null, phone: l.phone ?? null } : {}),
  };
}

export const location = query({
  args: { id: v.union(v.number(), v.null()), language: lang },
  handler: async (ctx, args) => {
    const l = await byNum(ctx, "locations", args.id);
    return l ? await locationShape(ctx, l, args.language) : null;
  },
});

export const locationList = query({
  args: { language: lang, withCoordsOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("locations").take(3000);
    // Their hours too, to say what's open: a small table, read once here instead of once per place on the phone.
    const hours = new Map<string, { days: number[]; open_time: string; close_time: string }[]>();
    for (const h of await ctx.db.query("openingHours").take(5000)) hours.set(h.locationId, [...(hours.get(h.locationId) ?? []), { days: h.days, open_time: h.openTime, close_time: h.closeTime }]);
    const out = [];
    for (const l of rows) {
      if (args.withCoordsOnly && (l.latitude === undefined || l.longitude === undefined)) continue;
      const open = hours.get(l._id);
      out.push({ ...(await locationShape(ctx, l, args.language, false)), ...(open ? { hours: open } : {}) });
    }
    return out;
  },
});

export const locationCount = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("locations").take(10000)).filter((l) => !l.special).length,
});

export const locationListByIds = query({
  args: { ids: v.array(v.number()), language: lang },
  handler: async (ctx, args) => {
    const rows = await manyByNum(ctx, "locations", args.ids);
    const out = [];
    for (const l of rows) out.push(await locationShape(ctx, l, args.language, false));
    return out;
  },
});

const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
const num = (x: unknown) => {
  const n = typeof x === "string" ? parseFloat(x) : typeof x === "number" ? x : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export async function locationFields(ctx: QueryCtx, a: Record<string, unknown>) {
  const out: Partial<Doc<"locations">> = {};
  if ("name" in a) {
    const name = str(a.name);
    if (!name) throw new ConvexError({ code: "NAME", message: "A place needs a name." });
    out.name = name;
  }
  for (const k of ["address", "city", "postcode", "wifi", "website", "instagram", "phone"] as const) {
    if (k in a) out[k] = str(a[k]);
  }
  if ("latitude" in a) out.latitude = num(a.latitude);
  if ("longitude" in a) out.longitude = num(a.longitude);
  if ("type" in a) {
    const t = a.type && typeof a.type === "object" ? (a.type as { id: number }).id : (a.type as number | null);
    out.typeId = (await byNum(ctx, "locationTypes", t))?._id;
  }
  if ("attributes" in a) {
    out.attributeIds = (await manyByNum(ctx, "attributes", (a.attributes as number[] | null) ?? [])).map((x) => x._id);
  }
  return out;
}

const hoursInput = v.array(
  v.object({
    open_time: v.string(),
    close_time: v.string(),
    days: v.array(v.number()),
    id: v.optional(v.any()),
    location_id: v.optional(v.any()),
  }),
);

export const insertLocation = mutation({
  args: { data: v.any(), opening: v.optional(hoursInput), language: lang },
  handler: async (ctx, args) => {
    const me = await requireEditor(ctx);
    const f = await locationFields(ctx, args.data ?? {});
    if (!f.name) throw new ConvexError({ code: "NAME", message: "A place needs a name." });
    const n = await nextNum(ctx, "locations");
    const id = await ctx.db.insert("locations", { attributeIds: [], favouriteCount: 0, ...f, name: f.name, num: n });
    // Live at once (they may be standing in it); an admin looks it over afterwards (edits.ts).
    if (!me.isAdmin) await ctx.db.insert("edits", { kind: "place", num: n, added: true, userId: me._id, status: "waiting", changes: [], at: Date.now() });
    await tellLive(ctx, me, { kind: "place", num: n, name: f.name, added: true });
    await addHours(ctx, id, args.opening ?? []);
    return await locationShape(ctx, (await ctx.db.get("locations", id))!, args.language);
  },
});

/** This and the hours below: only copies of the app from before edits.submit still call them. */
export const updateLocation = mutation({
  args: { id: v.number(), data: v.any(), language: lang },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const l = await mustNum(ctx, "locations", args.id);
    const { id: _ignore, ...rest } = (args.data ?? {}) as Record<string, unknown>;
    await ctx.db.patch("locations", l._id, await locationFields(ctx, rest));
    return await locationShape(ctx, (await ctx.db.get("locations", l._id))!, args.language);
  },
});

/**
 * Staff, from the CLI only: these places (by number) become this kind. Answers what each was and is now.
 * `npx convex run places:setKind '{"nums":[12,34],"kind":"Bar-tabac"}'`
 */
export const setKind = internalMutation({
  args: { nums: v.array(v.number()), kind: v.string() },
  handler: async (ctx, a) => {
    const kind = (await ctx.db.query("locationTypes").take(100)).find((t) => t.name === a.kind);
    if (!kind) throw new ConvexError({ code: "NO_KIND", message: `No kind of place called ${a.kind}.` });
    const out = [];
    for (const n of a.nums) {
      const l = await mustNum(ctx, "locations", n);
      if (l.special) throw new ConvexError({ code: "SPECIAL", message: `${l.name} is a special place.` });
      const was = l.typeId ? (await lookUp(ctx, "locationTypes", l.typeId))?.name ?? null : null;
      await ctx.db.patch("locations", l._id, { typeId: kind._id });
      out.push(`${n} ${l.name}: ${was ?? "none"} → ${kind.name}`);
    }
    return out;
  },
});

/**
 * Staff, from the CLI only: corrects a place from what it says itself (its sign, its Instagram). Only what's given changes;
 * `labels` are added to its own; `hours`, when given, replace all of its hours. Answers what it is now.
 * `npx convex run places:amend '{"num":51,"address":"32 Rue Mazagran","kind":"Coffee shop","labels":["Food"],"hours":[{"days":[2,3],"open":"09:00","close":"16:00"}]}'`
 */
export const amend = internalMutation({
  args: {
    num: v.number(),
    address: v.optional(v.string()),
    postcode: v.optional(v.string()),
    instagram: v.optional(v.string()),
    website: v.optional(v.string()),
    kind: v.optional(v.string()),
    labels: v.optional(v.array(v.string())),
    hours: v.optional(v.array(v.object({ days: v.array(v.number()), open: v.string(), close: v.string() }))),
  },
  handler: async (ctx, { num: n, kind, labels, hours, ...fields }) => {
    const l = await mustNum(ctx, "locations", n);
    if (l.special) throw new ConvexError({ code: "SPECIAL", message: `${l.name} is a special place.` });
    const patch: Partial<Doc<"locations">> = { ...fields };
    if (kind) {
      const type = (await ctx.db.query("locationTypes").take(100)).find((t) => t.name === kind);
      if (!type) throw new ConvexError({ code: "NO_KIND", message: `No kind of place called ${kind}.` });
      patch.typeId = type._id;
    }
    if (labels?.length) {
      const all = (await ctx.db.query("attributes").take(200)).filter((a) => a.type === "location");
      const ids = labels.map((name) => {
        const a = all.find((x) => x.name === name);
        if (!a) throw new ConvexError({ code: "NO_LABEL", message: `No label called ${name}.` });
        return a._id;
      });
      patch.attributeIds = [...l.attributeIds, ...ids.filter((id) => !l.attributeIds.includes(id))];
    }
    if (hours) {
      for (const h of hours) if (!h.days.length || h.days.some((d) => d < 1 || d > 7) || !/^\d\d:\d\d$/.test(h.open) || !/^\d\d:\d\d$/.test(h.close)) throw new ConvexError({ code: "HOURS", message: "Days are 1 (Monday) to 7, times HH:MM." });
      for (const h of await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(50)) await ctx.db.delete("openingHours", h._id);
      await addHours(ctx, l._id, hours.map((h) => ({ days: h.days, open_time: h.open, close_time: h.close })));
    }
    if (Object.keys(patch).length) await ctx.db.patch("locations", l._id, patch);
    const now = (await ctx.db.get("locations", l._id))!;
    const kept = await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(50);
    return { name: now.name, address: now.address ?? null, instagram: now.instagram ?? null, labels: now.attributeIds.length, hours: kept.map((h) => `${h.days.join("")} ${h.openTime}-${h.closeTime}`) };
  },
});

// ---------------------------------------------------------------- delete

/** Someone has been: a visit or a coffee logged there. Such a place stays, so nobody's calendar or stats lose it. */
async function visited(ctx: QueryCtx, l: Doc<"locations">) {
  if (await ctx.db.query("visits").withIndex("by_location_time", (q) => q.eq("locationId", l._id)).first()) return true;
  return !!(await ctx.db.query("visitDrinks").withIndex("by_location_time", (q) => q.eq("locationId", l._id)).first());
}

/** Whether an admin may delete this place: never a special one ("home", "work", "away"), and only if nobody's been. */
export const deletable = query({
  args: { id: v.number() },
  handler: async (ctx, args) => {
    const me = await getMember(ctx);
    if (!me?.isAdmin) return false;
    const l = await byNum(ctx, "locations", args.id);
    return !!l && !l.special && !(await visited(ctx, l));
  },
});

/**
 * Admins only: a place added by mistake or twice, that nobody has been to. What hangs off it goes too: its hours,
 * favourites, dislikes, "been there" marks, likes of drinks there and edits waiting on it. Crawls skip a stop that's gone
 * (crawls.ts), so they're left as they are.
 */
export const deleteLocation = mutation({
  args: { id: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await removeLocation(ctx, await mustNum(ctx, "locations", args.id));
    return null;
  },
});

/** Staff, from the CLI only: the same as an admin's delete, with the same checks. `npx convex run places:remove '{"nums":[140]}'` */
export const remove = internalMutation({
  args: { nums: v.array(v.number()) },
  handler: async (ctx, { nums }) => {
    const gone = [];
    for (const n of nums) {
      const l = await mustNum(ctx, "locations", n);
      await removeLocation(ctx, l);
      gone.push(`${n} ${l.name}`);
    }
    return gone;
  },
});

export async function removeLocation(ctx: MutationCtx, l: Doc<"locations">) {
  if (l.special) throw new ConvexError({ code: "SPECIAL", message: "This place can't be deleted." });
  if (await visited(ctx, l)) throw new ConvexError({ code: "VISITED", message: "Someone has been to this place, so it can't be deleted." });
  for (const h of await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(500)) await ctx.db.delete("openingHours", h._id);
  for (const table of ["favouriteLocations", "dislikedLocations", "beenLocations", "tastes"] as const) {
    for (const row of await ctx.db.query(table).withIndex("by_location", (q) => q.eq("locationId", l._id)).take(5000)) await ctx.db.delete(table, row._id);
  }
  for (const e of await ctx.db.query("edits").withIndex("by_target", (q) => q.eq("kind", "place").eq("num", l.num)).take(500)) await ctx.db.delete("edits", e._id);
  await ctx.db.delete("locations", l._id);
}

// ----------------------------------------------------------------- hours

const hoursShape = (h: Doc<"openingHours">, locationNum: number) => ({
  id: h.num,
  location_id: locationNum,
  days: h.days,
  open_time: h.openTime,
  close_time: h.closeTime,
});

export const openingHours = query({
  args: { locationId: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    const l = await byNum(ctx, "locations", args.locationId);
    if (!l) return [];
    const rows = await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(50);
    return rows.map((h) => hoursShape(h, l.num));
  },
});

type Hours = { open_time: string; close_time: string; days: number[] }[];

async function replaceHours(ctx: MutationCtx, locationNum: number, data: Hours) {
  await requireAdmin(ctx);
  const l = await mustNum(ctx, "locations", locationNum);
  const old = await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", l._id)).take(100);
  for (const o of old) await ctx.db.delete("openingHours", o._id);
  await addHours(ctx, l._id, data);
  return locationNum;
}

export async function addHours(ctx: MutationCtx, locationId: Id<"locations">, data: Hours) {
  for (const h of data) {
    await ctx.db.insert("openingHours", {
      num: await nextNum(ctx, "openingHours"),
      locationId,
      days: h.days,
      openTime: h.open_time,
      closeTime: h.close_time,
    });
  }
}

export const updateOpeningHours = mutation({
  args: { id: v.number(), data: hoursInput },
  handler: (ctx, args) => replaceHours(ctx, args.id, args.data),
});
