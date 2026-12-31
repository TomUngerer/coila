/** The coffee beans someone has (lib/caps.ts). Worked out from their visits, so shown to whoever may see those. */
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { getMember } from "./lib/auth";
import { broughtIn, viewer } from "./lib/buddies";
import { beanFor, COLOURS, hasCoilaCap } from "./lib/caps";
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

/** The golden bean, for everyone to see, and on your own how many of the people you invited are friends so far. */
export const golden = query({
  args: { user: v.id("users") },
  returns: v.object({ has: v.boolean(), n: v.union(v.number(), v.null()) }),
  handler: async (ctx, { user }) => {
    const me = await getMember(ctx), u = me ? await ctx.db.get("users", user) : null;
    if (!me || !u) return { has: false, n: null };
    return { has: !!u.goldBean, n: user === me._id && !u.goldBean ? await broughtIn(ctx, user) : null };
  },
});

/** One for each café, the most roasted first. None to someone who may not see their visits. */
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
    const out = [];
    for (const [id, { size: visits }] of days) {
      const l = await ctx.db.get("locations", id), colour = beanFor(visits);
      if (l && !l.special && colour) out.push({ num: l.num, name: l.name, colour, visits });
    }
    return out.sort((a, b) => COLOURS.indexOf(b.colour) - COLOURS.indexOf(a.colour) || b.visits - a.visits);
  },
});
