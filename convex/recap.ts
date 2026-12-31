/** A month looked back on (the Calendar's recap): what was new and who was there. Never a score, nor how much was drunk. */
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { getMember } from "./lib/auth";
import { beanFor } from "./lib/caps";
import { viewer } from "./lib/buddies";
import { capColour } from "./schema";

/** Your own month, from `start` to `end`. `first`: when your first visit was, so nobody pages back into nothing. */
export const month = query({
  args: { start: v.number(), end: v.number() },
  returns: v.object({
    first: v.union(v.number(), v.null()),
    visits: v.number(),
    discovered: v.array(v.object({ num: v.number(), name: v.string() })),
    usual: v.union(v.null(), v.object({ num: v.number(), name: v.string(), times: v.number() })),
    saw: v.array(v.object({ user_id: v.id("users"), username: v.string(), name: v.string(), times: v.number() })),
    roasted: v.array(v.object({ num: v.number(), name: v.string(), colour: capColour })),
  }),
  handler: async (ctx, { start, end }) => {
    const me = await getMember(ctx);
    const out = { first: null as number | null, visits: 0, discovered: [] as any[], usual: null as any, saw: [] as any[], roasted: [] as any[] };
    if (!me) return out;
    const who = await viewer(ctx);
    // Everything up to the end of the month: a café is new when nothing comes before it, and a bean counts all your days there.
    const all = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", me._id).lte("timestamp", end)).order("desc").take(5000);
    out.first = all.at(-1)?.timestamp ?? null;
    // A visit's `expires` is the end of its day: a café counts once in each, as for the beans (caps.ts).
    const days = new Map<Id<"locations">, { before: Set<number>; all: Set<number> }>();
    const mates = new Map<Id<"users">, number>();
    for (const x of all) {
      const at = days.get(x.locationId) ?? { before: new Set<number>(), all: new Set<number>() };
      at.all.add(x.expires);
      if (x.timestamp < start) at.before.add(x.expires);
      else {
        out.visits++;
        for (const id of await who.company(x)) mates.set(id, (mates.get(id) ?? 0) + 1);
      }
      days.set(x.locationId, at);
    }
    for (const [id, d] of days) {
      const was = beanFor(d.before.size), is = beanFor(d.all.size);
      if (d.before.size === d.all.size || (d.before.size && was === is)) continue;
      const l = await ctx.db.get("locations", id);
      if (!l || l.special) continue;
      if (!d.before.size) out.discovered.push({ num: l.num, name: l.name });
      else if (is) out.roasted.push({ num: l.num, name: l.name, colour: is });
    }
    const drinks = new Map<Id<"drinks">, number>();
    for (const r of await ctx.db.query("visitDrinks").withIndex("by_user_time", (q) => q.eq("userId", me._id).gte("timestamp", start).lte("timestamp", end)).take(2000)) drinks.set(r.drinkId, (drinks.get(r.drinkId) ?? 0) + 1);
    const [top] = [...drinks].sort((a, b) => b[1] - a[1]);
    const d = top && top[1] > 1 ? await ctx.db.get("drinks", top[0]) : null;
    if (d) out.usual = { num: d.num, name: d.name, times: top[1] };
    for (const [id, times] of [...mates].sort((a, b) => b[1] - a[1])) {
      const u = await ctx.db.get("users", id);
      if (u?.username) out.saw.push({ user_id: id, username: u.username, name: u.firstName || `@${u.username}`, times });
    }
    return out;
  },
});
