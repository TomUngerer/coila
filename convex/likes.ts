/**
 * Favourites and dislikes for drinks, places and crawls
 * (api/favourites, api/dislikes in the app).
 */
import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { getMember, requireMember } from "./lib/auth";
import { iso, mustNum, nameIn } from "./lib/ids";
import { locationShape } from "./places";

type Kind = "drinks" | "locations" | "crawls";
/** "been": places you've been, ticked by hand (places only). */
type Mode = "favourite" | "disliked" | "been";
const kind = v.union(v.literal("drinks"), v.literal("locations"), v.literal("crawls"));
const mode = v.union(v.literal("favourite"), v.literal("disliked"), v.literal("been"));

function tableOf(k: Kind, m: Mode) {
  if (k === "drinks") return m === "favourite" ? "favouriteDrinks" : "dislikedDrinks";
  if (k === "locations") return m === "favourite" ? "favouriteLocations" : m === "been" ? "beenLocations" : "dislikedLocations";
  return "favouriteCrawls";
}

async function rowsFor(ctx: QueryCtx, k: Kind, m: Mode, userId: string) {
  const t = tableOf(k, m);
  return (await ctx.db
    .query(t as "favouriteDrinks")
    .withIndex("by_user", (q) => q.eq("userId", userId as never))
    .order("desc")
    .take(1000)) as unknown as Array<{ _id: string; _creationTime: number; drinkId?: any; locationId?: any; crawlId?: any }>;
}

/** The signed-in user's ids (useMeFavouriteDrinksList and friends). */
export const myIds = query({
  args: { kind, mode },
  handler: async (ctx, args) => {
    const me = await getMember(ctx);
    if (!me) return [];
    const rows = await rowsFor(ctx, args.kind, args.mode, me._id);
    const out: number[] = [];
    for (const r of rows) {
      const ref = r.drinkId ?? r.locationId ?? r.crawlId;
      const doc = (await ctx.db.get(ref)) as { num: number } | null;
      if (doc) out.push(doc.num);
    }
    return out;
  },
});

/** Places you've been: the ones you ticked, and the ones you've checked in at (those can't be unticked). */
export const beenIds = query({
  args: {},
  handler: async (ctx) => {
    const me = await getMember(ctx);
    if (!me) return { ticked: [] as number[], visited: [] as number[] };
    const ticked: number[] = [];
    for (const r of await rowsFor(ctx, "locations", "been", me._id)) {
      const doc = await ctx.db.get("locations", r.locationId);
      if (doc) ticked.push(doc.num);
    }
    const seen = new Set<string>();
    const visited: number[] = [];
    const visits = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", me._id)).order("desc").take(2000);
    for (const vis of visits) {
      if (seen.has(vis.locationId)) continue;
      seen.add(vis.locationId);
      const doc = await ctx.db.get("locations", vis.locationId);
      if (doc) visited.push(doc.num);
    }
    return { ticked, visited };
  },
});

/** Someone's list with details (useUserFavouriteDrinksList and friends). */
export const userList = query({
  args: { kind, mode, userId: v.union(v.id("users"), v.null()), limit: v.optional(v.number()), language: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!args.userId || !(await getMember(ctx))) return [];
    const rows = (await rowsFor(ctx, args.kind, args.mode, args.userId)).slice(0, args.limit ?? 10);
    const out = [];
    for (const r of rows) {
      if (args.kind === "drinks") {
        const d = await ctx.db.get("drinks", r.drinkId);
        if (!d) continue;
        const type = d.typeId ? await ctx.db.get("drinkTypes", d.typeId) : null;
        out.push({
          id: r._id,
          created_at: iso(r._creationTime),
          drink: { id: d.num, name: d.name, type: type ? { name: nameIn(type, args.language) } : null },
        });
      } else if (args.kind === "locations") {
        const l = await ctx.db.get("locations", r.locationId);
        if (!l) continue;
        out.push({ id: r._id, created_at: iso(r._creationTime), location: await locationShape(ctx, l, args.language, false) });
      }
    }
    return out;
  },
});

export const toggle = mutation({
  args: { kind, mode, num: v.number(), isOn: v.boolean() },
  handler: async (ctx, args) => {
    const me = await requireMember(ctx);
    if (args.mode === "been" && args.kind !== "locations") throw new ConvexError({ code: "BAD_KIND", message: "Only places can be ticked as been." });
    const target = await mustNum(ctx, args.kind, args.num);
    const field = args.kind === "drinks" ? "drinkId" : args.kind === "locations" ? "locationId" : "crawlId";
    const t = tableOf(args.kind, args.mode);
    const existing = await (ctx.db
      .query(t as "favouriteDrinks")
      .withIndex("by_user", (q) => q.eq("userId", me._id).eq(field as never, target._id as never))
      .take(5));
    if (args.isOn) {
      for (const e of existing) await ctx.db.delete(t as "favouriteDrinks", e._id as never);
    } else if (existing.length === 0) {
      await ctx.db.insert(t as "favouriteDrinks", { userId: me._id, [field]: target._id } as never);
    }
    if (args.mode === "favourite" && args.kind !== "crawls") {
      const delta = args.isOn ? -existing.length : existing.length === 0 ? 1 : 0;
      const doc = target as { _id: any; favouriteCount: number };
      if (delta) await ctx.db.patch(doc._id, { favouriteCount: Math.max(0, doc.favouriteCount + delta) } as never);
    }
    return null;
  },
});
