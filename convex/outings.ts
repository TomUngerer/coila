/**
 * Joining a mate who's out, and asking mates to come out. One row per person and host: "invited" until they say yes,
 * then "going", then "there" once they check in, until the host adds them, or it's 4 in the morning.
 */
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getMember, requireMember } from "./lib/auth";
import { areBuddies } from "./lib/buddies";
import { notify } from "./lib/notify";
import { iso, mustNum } from "./lib/ids";
import { expiresAfter, stillOut } from "./visits";

const MAX_INVITED = 20;

/** Where they are right now, for their friends to see: not once they've probably left. Hidden visits and ninjas stay hidden. */
async function openVisit(ctx: QueryCtx, userId: Id<"users">, now: number) {
  const row = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", userId)).order("desc").first();
  if (!row || row.isPrivate || !(await stillOut(ctx, row, now))) return null;
  return (await ctx.db.get("users", userId))?.ninja ? null : row;
}

const between = (ctx: QueryCtx, userId: Id<"users">, hostId: Id<"users">) =>
  ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", userId).eq("hostId", hostId)).first();
const allOf = (ctx: QueryCtx, userId: Id<"users">) =>
  ctx.db.query("outings").withIndex("by_user", (q) => q.eq("userId", userId)).take(100);

/** Answered, or over: what that host asked them is read, so the bell goes quiet. */
async function answered(ctx: MutationCtx, userId: Id<"users">, hostId: Id<"users">) {
  const host = await ctx.db.get("users", hostId);
  const rows = await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(30);
  for (const n of rows) if (n.readAt === undefined && n.actor === host?.username && (n.kind === "invite" || n.kind === "moved")) await ctx.db.patch("notifications", n._id, { readAt: Date.now() });
}

/** They had said yes, and now it's no. Told a little later, in case it was a slip. */
const SLIP_MS = 8000;
async function dropOut(ctx: MutationCtx, o: Doc<"outings">) {
  await ctx.db.patch("outings", o._id, { left: true, cleared: undefined });
  if (o.status === "going") await ctx.scheduler.runAfter(SLIP_MS, internal.outings.tellDropped, { id: o._id });
}
export const tellDropped = internalMutation({
  args: { id: v.id("outings") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const o = await ctx.db.get("outings", id);
    if (!o?.left || o.status !== "going" || o.expires <= Date.now()) return null;
    const [me, place] = [await ctx.db.get("users", o.userId), await ctx.db.get("locations", o.locationId)];
    if (!me?.username || !place) return null;
    await notify(ctx, { userId: o.hostId, body: `@${me.username} isn't coming to ${place.name} after all.`, kind: "dropped", actor: me.username, place: place.name, placeNum: place.num });
    return null;
  },
});

export async function go(ctx: MutationCtx, me: Doc<"users">, hostId: Id<"users">, place: Doc<"locations">, expires: number, had: Doc<"outings"> | null) {
  // Already on the way there: the host has been told.
  if (had?.status === "going" && !had.left && had.locationId === place._id && had.expires > Date.now()) return;
  // On the way to one place at a time: whoever else expected them hears they aren't coming. Invitations from others stay.
  for (const o of await allOf(ctx, me._id)) {
    if (o.hostId === hostId || o.expires <= Date.now()) await ctx.db.delete("outings", o._id);
    else if (o.status === "going" && !o.left) await dropOut(ctx, o);
  }
  await ctx.db.insert("outings", { userId: me._id, hostId, locationId: place._id, status: "going", at: Date.now(), expires });
  await answered(ctx, me._id, hostId);
  await notify(ctx, { userId: hostId, body: `@${me.username} is on the way to ${place.name}.`, kind: "join", actor: me.username, place: place.name, placeNum: place.num });
}

/** "I'm coming": to a mate who's out, or yes to an invitation, even after saying no to it. */
export const join = mutation({
  args: { hostId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { hostId }) => {
    const me = await requireMember(ctx);
    const now = Date.now();
    const had = await between(ctx, me._id, hostId);
    if (had && had.status !== "there" && had.expires > now) {
      const place = await ctx.db.get("locations", had.locationId);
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

/** Not coming, after all or at all. The host is only told if they were expecting them. `undo`: it was a slip, so it's as it was. */
export const leave = mutation({
  args: { hostId: v.id("users"), undo: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { hostId, undo }) => {
    const me = await requireMember(ctx);
    const had = await between(ctx, me._id, hostId);
    if (!had || had.status === "there") return null;
    if (undo) await ctx.db.patch("outings", had._id, { left: undefined, cleared: undefined });
    else if (!had.left) {
      await dropOut(ctx, had);
      await answered(ctx, me._id, hostId);
    }
    return null;
  },
});

/** Someone who can't come: off your list, and not to be asked again before tomorrow. Anyone else you've asked stays on it. `undo`: back on it. */
export const clear = mutation({
  args: { userId: v.id("users"), undo: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { userId, undo }) => {
    const me = await requireMember(ctx);
    const had = await between(ctx, userId, me._id);
    if (had?.left) await ctx.db.patch("outings", had._id, { cleared: undo ? undefined : true });
    return null;
  },
});

/** The host calls it off, for these people: they're told. A no stays a no. */
export const cancel = mutation({
  args: { userIds: v.array(v.id("users")) },
  returns: v.null(),
  handler: async (ctx, { userIds }) => {
    const me = await requireMember(ctx);
    if (userIds.length > 100) throw new ConvexError({ code: "TOO_MANY", message: "Too many people at once." });
    for (const userId of new Set(userIds)) {
      const had = await between(ctx, userId, me._id);
      if (!had || had.left || had.status === "there") continue;
      const place = await ctx.db.get("locations", had.locationId);
      await ctx.db.delete("outings", had._id);
      if (had.expires <= Date.now()) continue;
      await answered(ctx, userId, me._id);
      await notify(ctx, { userId, body: `@${me.username} called it off at ${place?.name ?? "the café"}.`, kind: "off", actor: me.username, place: place?.name, placeNum: place?.num });
    }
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
      // A no is for the day, wherever it is.
      if (had?.left && had.expires > now) continue;
      // Asked already, coming or there: not twice for the same bar.
      if (had && had.expires > now && had.locationId === place._id) { asked++; continue; }
      // Asked to another place: you've moved on. Whoever was on the way still is, to the new one; whoever was there is asked again.
      if (had && had.expires > now) {
        await ctx.db.patch("outings", had._id, { locationId: place._id, from: had.locationId, status: had.status === "there" ? "invited" : had.status, at: now, expires: expiresAfter(now) });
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

/** For Today: where you're going, who asked you out, who's on the way to you or there already, and who you've asked. */
export const mine = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const me = await getMember(ctx);
    if (!me) return { plans: [], coming: [], asked: [], declined: [], last: null };
    const plans = [];
    // Said no to, but it's still on: the notification lets them change their mind.
    const declined: { host_id: Id<"users">; host: string }[] = [];
    for (const o of await allOf(ctx, me._id)) {
      if (o.expires <= now || o.status === "there") continue;
      const [host, place] = [await ctx.db.get("users", o.hostId), await ctx.db.get("locations", o.locationId)];
      if (!host?.username || !place) continue;
      if (o.left) { declined.push({ host_id: host._id, host: host.username }); continue; }
      // Where the host is, and who with: for a mate, and never a ninja or a hidden visit.
      const visit = (await areBuddies(ctx, me._id, o.hostId)) ? await openVisit(ctx, o.hostId, now) : null;
      const here = visit?.locationId === place._id;
      const other = visit && !here ? await ctx.db.get("locations", visit.locationId) : null;
      const from = o.from ? await ctx.db.get("locations", o.from) : null;
      const mates: Id<"users">[] = [], names: string[] = [];
      if (visit && here) for (const id of visit.attendeeIds) {
        const u = id === me._id ? null : await ctx.db.get("users", id);
        if (u && !u.ninja) { mates.push(id); names.push(u.firstName || `@${u.username}`); }
      }
      plans.push({
        mates, mate_names: names,
        host_id: host._id, host: host.username, host_name: host.firstName || `@${host.username}`, going: o.status === "going", at: iso(o.at),
        /** The host is there; or at another café, without having moved everyone. */
        here, elsewhere: other && !other.special ? other.name : null,
        moved: !!from, from: from?.name ?? null,
        place: { id: place.num, name: place.name, address: place.address ?? null, latitude: place.latitude ?? null, longitude: place.longitude ?? null },
      });
    }
    const coming: string[] = [];
    // `no`: they can't make it. `dropped`: they had said yes. `cleared`: off the list, but still not to be asked. `there`: they've arrived.
    const asked: { id: Id<"users">; name: string; going: boolean; there: boolean; no: boolean; dropped: boolean; cleared: boolean; place: number | null; where: string | null; at: number }[] = [];
    let last: { place: number; at: number } | null = null;
    for (const o of await ctx.db.query("outings").withIndex("by_host", (q) => q.eq("hostId", me._id)).take(100)) {
      if (o.expires <= now) continue;
      const user = await ctx.db.get("users", o.userId);
      if (!user?.username) continue;
      const place = await ctx.db.get("locations", o.locationId);
      if (place && (!last || o.at > last.at)) last = { place: place.num, at: o.at };
      const going = o.status === "going" && !o.left, there = o.status === "there";
      // Only while they're still there, as far as their friends can tell.
      if (there && (await openVisit(ctx, user._id, now))?.locationId !== o.locationId) continue;
      if (going || there) coming.push(user.username);
      asked.push({ id: user._id, name: user.firstName || `@${user.username}`, going, there, no: !!o.left, dropped: !!o.left && o.status === "going", cleared: !!o.left && !!o.cleared, place: place?.num ?? null, where: place?.name ?? null, at: o.at });
    }
    // Where you're going first, then the latest invitation. `last`: the café you asked people to last.
    return { plans: plans.sort((a, b) => Number(b.going) - Number(a.going) || (a.at < b.at ? 1 : -1)), coming, asked, declined, last: last?.place ?? null };
  },
});

/**
 * Checked in: whoever you were joining there, you've arrived (visits.ts), and they're told, unless the check-in tells
 * them already or it's hidden. `own`: your own check-in; null: someone else said you're with them.
 */
export async function arrived(ctx: MutationCtx, userId: Id<"users">, locationId: Id<"locations">, own: { hidden: boolean; withThem: Id<"users">[] } | null) {
  for (const o of await allOf(ctx, userId)) {
    // Been there, and gone on since.
    if (o.status === "there") { if (o.locationId !== locationId) await ctx.db.delete("outings", o._id); continue; }
    if (o.expires <= Date.now()) continue;
    if (o.locationId !== locationId && (await openVisit(ctx, o.hostId, Date.now()))?.locationId !== locationId) continue;
    await answered(ctx, userId, o.hostId);
    if (!own || own.hidden) { await ctx.db.delete("outings", o._id); continue; }
    await ctx.db.patch("outings", o._id, { status: "there", locationId, left: undefined, cleared: undefined, from: undefined });
    if (own.withThem.includes(o.hostId)) continue;
    const [me, place] = [await ctx.db.get("users", userId), await ctx.db.get("locations", locationId)];
    if (me?.username && place) await notify(ctx, { userId: o.hostId, body: `@${me.username} is at ${place.name}.`, kind: "there", actor: me.username, place: place.name, placeNum: place.num });
  }
}

/** The host says they're together: the invitation has done its job (visits.ts). */
export async function joined(ctx: MutationCtx, userId: Id<"users">, hostId: Id<"users">) {
  const had = await between(ctx, userId, hostId);
  if (had) await ctx.db.delete("outings", had._id);
}
