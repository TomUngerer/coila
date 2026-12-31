/** What you thought of a coffee at a café: a flat white isn't good or bad, one café's is. */
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { getMember, requireMember } from "./lib/auth";
import { viewer } from "./lib/buddies";
import { byNum, iso, mustNum, nameIn } from "./lib/ids";
import { locationShape } from "./places";

/** Where you've had this coffee, and what you thought of it there: the ones you liked first, then by how recent. Away is nowhere in particular. */
export const places = query({
  args: { drink: v.number(), language: v.optional(v.string()) },
  handler: async (ctx, { drink, language }) => {
    const me = await getMember(ctx);
    const d = me && (await byNum(ctx, "drinks", drink));
    if (!me || !d) return [];
    const at = new Map<Id<"locations">, { times: number; last: number }>();
    for (const r of await ctx.db.query("visitDrinks").withIndex("by_user_time", (q) => q.eq("userId", me._id)).order("desc").take(3000)) {
      if (r.drinkId !== d._id) continue;
      const seen = at.get(r.locationId);
      if (seen) seen.times++; else at.set(r.locationId, { times: 1, last: r.timestamp });
    }
    const said = new Map<Id<"locations">, boolean>();
    for (const r of await ctx.db.query("tastes").withIndex("by_user", (q) => q.eq("userId", me._id).eq("drinkId", d._id)).take(500)) said.set(r.locationId, r.liked);
    const out = [];
    for (const id of new Set([...at.keys(), ...said.keys()])) {
      const l = await ctx.db.get("locations", id);
      if (!l || l.special === "away") continue;
      const had = at.get(id);
      out.push({ id: l.num, location: await locationShape(ctx, l, language, false), times: had?.times ?? 0, last: had ? iso(had.last) : null, liked: said.get(id) ?? null });
    }
    const order = (x: { liked: boolean | null }) => (x.liked ? 0 : x.liked === null ? 1 : 2);
    return out.sort((a, b) => order(a) - order(b) || (b.last ?? "").localeCompare(a.last ?? ""));
  },
});

/** The cafés where your mates like this coffee, the most liked first. Only what they liked, from a visit you may see (lib/buddies.ts): never what wasn't for them. */
export const mates = query({
  args: { drink: v.number(), language: v.optional(v.string()) },
  handler: async (ctx, { drink, language }) => {
    const { me, knows, sees } = await viewer(ctx);
    const d = me && (await byNum(ctx, "drinks", drink));
    if (!me || !d) return [];
    const at = new Map<Id<"locations">, { user_id: Id<"users">; username: string }[]>();
    for (const f of await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", me._id)).take(200)) {
      const liked = (await ctx.db.query("tastes").withIndex("by_user", (q) => q.eq("userId", f.friendId).eq("drinkId", d._id)).take(100)).filter((r) => r.liked);
      if (!liked.length || !(await knows(f.friendId))) continue;
      const mate = await ctx.db.get("users", f.friendId);
      if (!mate?.username) continue;
      const logs = (await ctx.db.query("visitDrinks").withIndex("by_user_time", (q) => q.eq("userId", f.friendId)).order("desc").take(500)).filter((x) => x.drinkId === d._id);
      for (const r of liked) {
        for (const id of new Set(logs.filter((x) => x.locationId === r.locationId).map((x) => x.visitId))) {
          const visit = await ctx.db.get("visits", id);
          if (!visit || !(await sees(visit))) continue;
          at.set(r.locationId, [...(at.get(r.locationId) ?? []), { user_id: mate._id, username: mate.username }]);
          break;
        }
      }
    }
    const out = [];
    for (const [id, users] of [...at].sort((a, b) => b[1].length - a[1].length).slice(0, 30)) {
      const l = await ctx.db.get("locations", id);
      if (l && !l.special) out.push({ id: l.num, location: await locationShape(ctx, l, language, false), users });
    }
    return out;
  },
});

/** `liked`: true, false (not for me), or null to take it back. */
export const set = mutation({
  args: { drink: v.number(), place: v.number(), liked: v.union(v.boolean(), v.null()) },
  handler: async (ctx, { drink, place, liked }) => {
    const me = await requireMember(ctx);
    const d = await mustNum(ctx, "drinks", drink), l = await mustNum(ctx, "locations", place);
    if (l.special === "away") throw new ConvexError({ code: "BAD_PLACE", message: "That's not a place." });
    const row = await ctx.db.query("tastes").withIndex("by_user", (q) => q.eq("userId", me._id).eq("drinkId", d._id).eq("locationId", l._id)).unique();
    if (liked === null) { if (row) await ctx.db.delete("tastes", row._id); }
    else if (row) await ctx.db.patch("tastes", row._id, { liked });
    else await ctx.db.insert("tastes", { userId: me._id, drinkId: d._id, locationId: l._id, liked });
    return null;
  },
});

/**
 * The coffees someone rated, newest first. Yours: all of them. Someone else's says where they've been, so only the ones
 * they liked, from a visit you may see (lib/buddies.ts).
 */
export const of = query({
  args: { userId: v.union(v.id("users"), v.null()), limit: v.optional(v.number()), language: v.optional(v.string()) },
  handler: async (ctx, { userId, limit = 10, language }) => {
    const { me, sees } = await viewer(ctx);
    if (!userId || !me) return [];
    const mine = userId === me._id;
    const rows = await ctx.db.query("tastes").withIndex("by_user", (q) => q.eq("userId", userId)).take(1000);
    const logs: Doc<"visitDrinks">[] = mine || !rows.length ? [] : await ctx.db.query("visitDrinks").withIndex("by_user_time", (q) => q.eq("userId", userId)).order("desc").take(1000);
    const known = async (r: Doc<"tastes">) => {
      const visits = new Set(logs.filter((x) => x.drinkId === r.drinkId && x.locationId === r.locationId).map((x) => x.visitId));
      for (const id of visits) {
        const visit = await ctx.db.get("visits", id);
        if (visit && (await sees(visit))) return true;
      }
      return false;
    };
    const out = [];
    for (const r of rows.sort((a, b) => b._creationTime - a._creationTime)) {
      if (out.length >= limit) break;
      if (!mine && (!r.liked || !(await known(r)))) continue;
      const d = await ctx.db.get("drinks", r.drinkId), l = await ctx.db.get("locations", r.locationId);
      if (!d || !l) continue;
      const type = d.typeId ? await ctx.db.get("drinkTypes", d.typeId) : null;
      out.push({ id: r._id, liked: r.liked, drink: { id: d.num, name: d.name, type: type ? { name: nameIn(type, language) } : null }, location: { id: l.num, name: l.name } });
    }
    return out;
  },
});
