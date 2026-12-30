/**
 * Coffees and their types, location types and
 * attributes: api/drinks, api/attributes and
 * api/locations/location_type in the Android app. Rows come back in the
 * app's shapes (snake_case, integer `id`).
 */
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { getMember, requireAdmin, requireEditor } from "./lib/auth";
import { tellLive } from "./lib/notify";
import { byNum, iso, manyByNum, mustNum, nameIn, nextNum } from "./lib/ids";

const lang = v.optional(v.string());
const nul = <T extends ReturnType<typeof v.string>>(x: T) => v.optional(v.union(x, v.null()));

export async function drinkShape(ctx: QueryCtx, d: Doc<"drinks">, language?: string) {
  const type = d.typeId ? await ctx.db.get("drinkTypes", d.typeId) : null;
  const attrs = [];
  for (const a of d.attributeIds) {
    const doc = await ctx.db.get("attributes", a);
    if (doc) attrs.push(doc.num);
  }
  return {
    id: d.num,
    name: d.name,
    updated_at: iso(d._creationTime),
    attributes: attrs,
    favourite_count: d.favouriteCount,
    type: type ? { id: type.num, name: nameIn(type, language) } : null,
  };
}

// ---------------------------------------------------------------- drinks

export const drink = query({
  args: { id: v.union(v.number(), v.null()), language: lang },
  handler: async (ctx, args) => {
    const d = await byNum(ctx, "drinks", args.id);
    return d ? await drinkShape(ctx, d, args.language) : null;
  },
});

export const drinkList = query({
  args: { language: lang },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("drinks").take(2000);
    const out = [];
    for (const d of all) out.push(await drinkShape(ctx, d, args.language));
    return out.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const drinkCount = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("drinks").take(10000)).length,
});

/** Drinks people have logged somewhere: for Home and Away. What a bar serves is menus.drinksAt. */
export const drinksByLocation = query({
  args: { locationId: v.union(v.number(), v.null()), language: lang },
  handler: async (ctx, args) => {
    const loc = await byNum(ctx, "locations", args.locationId);
    if (!loc) return [];
    const rows = await ctx.db
      .query("visitDrinks")
      .withIndex("by_location_time", (q) => q.eq("locationId", loc._id))
      .take(1000);
    const seen = new Set<string>();
    const out = [];
    for (const r of rows) {
      if (seen.has(r.drinkId)) continue;
      seen.add(r.drinkId);
      const d = await ctx.db.get("drinks", r.drinkId);
      if (d) out.push(await drinkShape(ctx, d, args.language));
    }
    return out;
  },
});

const drinkInput = {
  name: v.optional(v.string()),
  type: v.optional(v.union(v.number(), v.null())),
  attributes: v.optional(v.union(v.array(v.number()), v.null())),
};

export async function drinkFields(ctx: QueryCtx, a: Record<string, unknown>) {
  const out: Partial<Doc<"drinks">> = {};
  if (a.name !== undefined) {
    const name = String(a.name).trim();
    if (!name) throw new ConvexError({ code: "NAME", message: "A coffee needs a name." });
    out.name = name;
  }
  if (a.type !== undefined) out.typeId = (await byNum(ctx, "drinkTypes", a.type as number | null))?._id;
  if (a.attributes !== undefined) {
    out.attributeIds = (await manyByNum(ctx, "attributes", (a.attributes as number[] | null) ?? [])).map((x) => x._id);
  }
  return out;
}

export const insertDrink = mutation({
  args: drinkInput,
  handler: async (ctx, args) => {
    const me = await requireEditor(ctx);
    const f = await drinkFields(ctx, args);
    if (!f.name) throw new ConvexError({ code: "NAME", message: "A coffee needs a name." });
    const num = await nextNum(ctx, "drinks");
    await ctx.db.insert("drinks", { attributeIds: [], favouriteCount: 0, ...f, name: f.name, num });
    // Live at once; an admin looks it over afterwards (edits.ts).
    if (!me.isAdmin) await ctx.db.insert("edits", { kind: "drink", num, added: true, userId: me._id, status: "waiting", changes: [], at: Date.now() });
    await tellLive(ctx, me, { kind: "drink", num, name: f.name, added: true });
    return { id: num, name: f.name };
  },
});

/** Only copies of the app from before edits.submit still call this. */
export const updateDrink = mutation({
  args: { id: v.number(), ...drinkInput },
  handler: async (ctx, { id, ...rest }) => {
    await requireAdmin(ctx);
    const d = await mustNum(ctx, "drinks", id);
    await ctx.db.patch("drinks", d._id, await drinkFields(ctx, rest));
    return null;
  },
});

// ----------------------------------------------------------------- types

export const drinkTypeList = query({
  args: { language: lang },
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("drinkTypes").take(500);
    return rows
      .map((t) => ({ id: t.num, name: nameIn(t, args.language) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const locationTypeList = query({
  args: { language: lang },
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("locationTypes").take(500);
    return rows
      .map((t) => ({ id: t.num, name: nameIn(t, args.language), name_fr: t.nameFr ?? "" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const insertLocationType = mutation({
  args: { name: v.string(), name_fr: nul(v.string()), language: lang },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const num = await nextNum(ctx, "locationTypes");
    const doc = { num, name: args.name.trim(), nameFr: args.name_fr?.trim() || undefined };
    await ctx.db.insert("locationTypes", doc);
    return { id: num, name: nameIn(doc, args.language) };
  },
});

// ------------------------------------------------------------ attributes

const attrShape = (a: Doc<"attributes">, withDescription = false) => ({
  id: a.num,
  name: a.name,
  icon: a.icon ?? "",
  type: a.type,
  ...(withDescription ? { description: a.description ?? "" } : {}),
});

export const attributeList = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("attributes").take(500);
    return rows.map((a) => attrShape(a)).sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const attribute = query({
  args: { id: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    const a = await byNum(ctx, "attributes", args.id);
    return a ? attrShape(a, true) : null;
  },
});

export const attributesByIds = query({
  args: { ids: v.array(v.number()) },
  handler: async (ctx, args) => {
    const rows = await manyByNum(ctx, "attributes", args.ids);
    return rows.map((a) => attrShape(a, true)).sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** The ids of the two special places, read once at start-up. */
export const specialIds = query({
  args: {},
  handler: async (ctx) => {
    await getMember(ctx);
    const home = await ctx.db.query("locations").withIndex("by_special", (q) => q.eq("special", "home")).first();
    const away = await ctx.db.query("locations").withIndex("by_special", (q) => q.eq("special", "away")).first();
    return { home: home?.num ?? -1, away: away?.num ?? -2 };
  },
});

/** Several drinks by id, in the order asked (Me › stats). */
export const drinksByIds = query({
  args: { ids: v.array(v.number()), language: lang },
  handler: async (ctx, args) => {
    const out = [];
    for (const d of await manyByNum(ctx, "drinks", args.ids)) out.push(await drinkShape(ctx, d, args.language));
    return out;
  },
});
