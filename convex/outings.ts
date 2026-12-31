/**
 * Joining a mate who's out, and asking mates to come out. One row per person and host: "invited" until they say yes,
 * then "going", until they check in there, say no, or it's 8 in the morning.
 */
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getMember, requireMember } from "./lib/auth";
import { areBuddies } from "./lib/buddies";
import { notify } from "./lib/notify";
import { iso, mustNum } from "./lib/ids";
import { expiresAfter } from "./visits";

const MAX_INVITED = 20;

/** Where they're checked in right now, for everyone to see. Hidden visits and ninjas stay hidden. */
async function openVisit(ctx: QueryCtx, userId: Id<"users">, now: number) {
  const row = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", userId)).order("desc").first();
  if (!row || row.isPrivate || row.expires <= now) return null;
  return (await ctx.db.get("users", userId))?.ninja ? null : row;
}

/** Where to go: the bar agreed on or, if the host has checked in somewhere since, that one. */
export async function destination(ctx: QueryCtx, o: Doc<"outings">, now: number): Promise<Id<"locations">> {
  const visit = (await areBuddies(ctx, o.userId, o.hostId)) ? await openVisit(ctx, o.hostId, now) : null;
  if (!visit || visit.timestamp <= o.at) return o.locationId;
  const place = await ctx.db.get("locations", visit.locationId);
  return place && !place.special ? place._id : o.locationId;
}

const between = (ctx: QueryCtx, userId: Id<"users">, hostId: Id<"users">) =>
  ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", userId).eq("hostId", hostId)).first();
const allOf = (ctx: QueryCtx, userId: Id<"users">) =>
  ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", userId)).take(100);

export async function go(ctx: MutationCtx, me: Doc<"users">, hostId: Id<"users">, place: Doc<"locations">, expires: number, had: Doc<"outings"> | null) {
  // Already on the way there: the host has been told.
  if (had?.status === "going" && !had.left && had.locationId === place._id && had.expires > Date.now()) return;
  // On the way to one place at a time; invitations from others stay.
  for (const o of await allOf(ctx, me._id)) if (o.status === "going" || o.hostId === hostId || o.expires <= Date.now()) await ctx.db.delete("outings", o._id);
  await ctx.db.insert("outings", { userId: me._id, hostId, locationId: place._id, status: "going", at: Date.now(), expires });
  await notify(ctx, { userId: hostId, body: `@${me.username} is on the way to ${place.name}.`, kind: "join", actor: me.username, place: place.name, placeNum: place.num });
}

/** "I'm coming": to a mate who's out, or yes to an invitation. */
export const join = mutation({
  args: { hostId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { hostId }) => {
    const me = await requireMember(ctx);
    const now = Date.now();
    const had = await between(ctx, me._id, hostId);
    if (had && !had.left && had.expires > now) {
      const place = await ctx.db.get("locations", await destination(ctx, had, now));
      if (place) await go(ctx, me, hostId, place, had.expires, had);
      return null;
    }
    const visit = hostId !== me._id && (await areBuddies(ctx, me._id, hostId)) ? await openVisit(ctx, hostId, now) : null;
    const place = visit ? await ctx.db.get("locations", visit.locationId) : null;
    if (!visit || !place || place.special) throw new ConvexError({ code: "GONE_HOME", message: "They're not out any more." });
    await go(ctx, me, hostId, place, visit.expires, null);
    return null;
  },
});

/** Not coming, after all or at all. The host isn't told. `undo`: it was a slip, so it's as it was. */
export const leave = mutation({
  args: { hostId: v.id("users"), undo: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { hostId, undo }) => {
    const me = await requireMember(ctx);
    const had = await between(ctx, me._id, hostId);
    if (had) await ctx.db.patch("outings", had._id, { left: undo ? undefined : true, cleared: undefined });
    return null;
  },
});

/** Someone who can't come: off your list, and not to be asked again before tomorrow. Anyone else you've asked stays on it. */
export const clear = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const me = await requireMember(ctx);
    const had = await between(ctx, userId, me._id);
    if (had?.left) await ctx.db.patch("outings", had._id, { cleared: true });
    return null;
  },
});

/** Ask people to come to a bar. Buddies only, so nobody hears from strangers. Answers how many were asked. */
export const invite = mutation({
  args: { place: v.number(), userIds: v.array(v.id("users")) },
  returns: v.number(),
  handler: async (ctx, { place: num, userIds }) => {
    const me = await requireMember(ctx);
    const place = await mustNum(ctx, "locations", num);
    if (place.special) throw new ConvexError({ code: "NO_PLACE", message: "Choose a bar." });
    if (userIds.length > MAX_INVITED) throw new ConvexError({ code: "TOO_MANY", message: "Too many people at once." });
    const now = Date.now();
    let asked = 0;
    for (const userId of new Set(userIds)) {
      if (userId === me._id || !(await areBuddies(ctx, userId, me._id))) continue;
      const had = await between(ctx, userId, me._id);
      // Asked already, or coming: not twice for the same bar.
      // A no is for the day, wherever it is.
      if (had?.left && had.expires > now) continue;
      if (had && had.expires > now && had.locationId === place._id) { asked++; continue; }
      // Asked to another place: you've moved on. Whoever was on the way still is, to the new one.
      if (had && had.expires > now) {
        await ctx.db.patch("outings", had._id, { locationId: place._id, at: now, expires: expiresAfter(now) });
        await notify(ctx, { userId, body: `@${me.username} has moved on: meet at ${place.name}.`, kind: "moved", actor: me.username, place: place.name, placeNum: place.num });
        asked++;
        continue;
      }
      if (had) await ctx.db.delete("outings", had._id);
      await ctx.db.insert("outings", { userId, hostId: me._id, locationId: place._id, status: "invited", at: now, expires: expiresAfter(now) });
      await notify(ctx, { userId, body: `@${me.username} asked you to join them at ${place.name}.`, kind: "invite", actor: me.username, place: place.name, placeNum: place.num });
      asked++;
    }
    return asked;
  },
});

/** For Today: where you're going, who asked you out, who's on the way to you, and who you've asked. */
export const mine = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const me = await getMember(ctx);
    if (!me) return { plans: [], coming: [], asked: [] };
    const plans = [];
    for (const o of await allOf(ctx, me._id)) {
      if (o.expires <= now || o.left) continue;
      const [host, place] = [await ctx.db.get("users", o.hostId), await ctx.db.get("locations", await destination(ctx, o, now))];
      if (!host?.username || !place) continue;
      // Who the host is there with: for a mate, and never a ninja.
      const visit = (await areBuddies(ctx, me._id, o.hostId)) ? await openVisit(ctx, o.hostId, now) : null;
      const mates: Id<"users">[] = [];
      if (visit?.locationId === place._id) for (const id of visit.attendeeIds) {
        const u = id === me._id ? null : await ctx.db.get("users", id);
        if (u && !u.ninja) mates.push(id);
      }
      plans.push({
        mates,
        host_id: host._id, host: host.username, going: o.status === "going", moved: place._id !== o.locationId, at: iso(o.at),
        place: { id: place.num, name: place.name, latitude: place.latitude ?? null, longitude: place.longitude ?? null },
      });
    }
    const coming: string[] = [];
    // `no`: they can't make it, or no longer. Today says so; no notification. `cleared`: not even there any more, but still not to be asked.
    const asked: { id: Id<"users">; name: string; going: boolean; no: boolean; cleared: boolean; place: number | null; where: string | null; at: number }[] = [];
    for (const o of await ctx.db.query("outings").withIndex("by_host", (q) => q.eq("hostId", me._id)).take(100)) {
      const going = o.status === "going" && !o.left;
      if (o.expires <= now) continue;
      const user = await ctx.db.get("users", o.userId);
      if (!user?.username) continue;
      if (going) coming.push(user.username);
      const place = await ctx.db.get("locations", o.locationId);
      asked.push({ id: user._id, name: user.firstName || `@${user.username}`, going, no: !!o.left, cleared: !!o.left && !!o.cleared, place: place?.num ?? null, where: place?.name ?? null, at: o.at });
    }
    // Where you're going first, then the latest invitation.
    return { plans: plans.sort((a, b) => Number(b.going) - Number(a.going) || (a.at < b.at ? 1 : -1)), coming, asked };
  },
});

/** Checked in: whoever you were joining there, you've arrived (visits.ts). */
export async function arrived(ctx: MutationCtx, userId: Id<"users">, locationId: Id<"locations">) {
  for (const o of await allOf(ctx, userId)) {
    if (o.locationId === locationId || (await destination(ctx, o, Date.now())) === locationId) await ctx.db.delete("outings", o._id);
  }
}

/** The host says they're together: the invitation has done its job (visits.ts). */
export async function joined(ctx: MutationCtx, userId: Id<"users">, hostId: Id<"users">) {
  const had = await between(ctx, userId, hostId);
  if (had) await ctx.db.delete("outings", had._id);
}
