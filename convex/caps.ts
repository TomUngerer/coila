/** The coffee beans someone has (lib/caps.ts). Worked out from their visits, so shown to whoever may see those. */
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { getMember } from "./lib/auth";
import { viewer } from "./lib/buddies";
import { beanFor, COLOURS, hasCoilaCap } from "./lib/caps";
import { byNum } from "./lib/ids";
import { capColour } from "./schema";

/** The Coilà bean: an editor's, and an admin's. Not while they're stopped. */
export const isEditor = query({
  args: { user: v.id("users") },
  returns: v.boolean(),
  handler: async (ctx, { user }) => {
    const u = (await getMember(ctx)) ? await ctx.db.get("users", user) : null;
    return !!u && hasCoilaCap(u);
  },
});

/**
 * One for each café, the most roasted first. Someone who may not see their visits only gets the gold ones, without saying
 * which café they're for: `num` and `name` are null.
 */
export const of = query({
  args: { user: v.id("users") },
  returns: v.array(v.object({ num: v.union(v.number(), v.null()), name: v.union(v.string(), v.null()), colour: capColour, visits: v.number() })),
  handler: async (ctx, { user }) => {
    const who = await viewer(ctx);
    if (!who.me) return [];
    // A visit's `expires` is the end of its day: a café counts once in each.
    const days = new Map<Id<"locations">, Set<number>>();
    for (const x of await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", user)).order("desc").take(5000)) {
      if (await who.sees(x)) days.set(x.locationId, (days.get(x.locationId) ?? new Set()).add(x.expires));
    }
    const gold = new Set<Id<"locations">>();
    for (const e of await ctx.db.query("edits").withIndex("by_user", (q) => q.eq("userId", user).eq("status", "approved")).take(2000)) {
      const l = e.kind === "place" ? await byNum(ctx, "locations", e.num) : null;
      if (l) gold.add(l._id);
    }
    const out = [];
    for (const id of new Set([...days.keys(), ...gold])) {
      const l = await ctx.db.get("locations", id), visits = days.get(id)?.size ?? 0, colour = beanFor(visits, gold.has(id));
      if (!l || l.special || !colour) continue;
      const known = visits > 0 || user === who.me._id;
      out.push({ num: known ? l.num : null, name: known ? l.name : null, colour, visits });
    }
    return out.sort((a, b) => COLOURS.indexOf(b.colour) - COLOURS.indexOf(a.colour) || b.visits - a.visits);
  },
});
