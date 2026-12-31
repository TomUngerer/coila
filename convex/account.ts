/** Deleting an account, and everything that was that person's. */
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember } from "./lib/auth";

const BATCH = 300;

/**
 * Deletes the signed-in person's account, once their password is checked (or, for someone who has none, their username typed). The profile, the photo, the email address and
 * every session go now, so nobody can see or use the account any more; purge() then clears what they logged.
 */
export const deleteAccount = mutation({
  args: { password: v.optional(v.string()), username: v.optional(v.string()) },
  handler: async (ctx, { password, username }) => {
    const me = await requireMember(ctx);
    // A wrong password is an answer, not an error: an error would undo the count of tries.
    // It throws for someone who has no password (they came with Google or an emailed link), whatever is asked.
    const check = await ctx.runMutation(components.authPassword.public.verifyPassword, { userId: me._id, password: password ?? "no-password-given" }).catch((e: unknown) => {
      if (String(e).includes("No password stored")) return null;
      throw e;
    });
    if (check && !check.success) return { success: false as const, userError: check.userError };
    if (check && password === undefined) return { success: false as const, userError: { error: "NEEDS_PASSWORD" as const } };
    if (!check && username?.trim().toLowerCase() !== me.username) return { success: false as const, userError: { error: "NEEDS_USERNAME" as const } };
    const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId: me._id });
    await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: sessions.map((s) => s.sessionId) });
    await ctx.runMutation(components.authEmail.verifiedEmails.deleteUser, { userId: me._id });
    await ctx.runMutation(components.authGoogle.provider.deleteUser, { userId: me._id });
    for (const d of await ctx.db.query("pushDevices").withIndex("by_user", (q) => q.eq("userId", me._id)).take(100)) await ctx.db.delete("pushDevices", d._id);
    if (me.imageId) await ctx.storage.delete(me.imageId);
    // Without a username, the rest of the app treats them as nobody. purge() removes the row last.
    await ctx.db.replace("users", me._id, {});
    await ctx.scheduler.runAfter(0, internal.account.purge, { userId: me._id, username: me.username });
    return { success: true as const };
  },
});

/** One batch of what's theirs. True once there's nothing left. */
async function purgeBatch(ctx: MutationCtx, userId: Id<"users">, username: string) {
  for (const table of ["tastes", "favouriteLocations", "dislikedLocations", "beenLocations", "favouriteCrawls", "userCrawls", "friendGroups", "friends", "cheers", "notifications", "pushDevices", "outings", "edits"] as const) {
    const rows = await ctx.db.query(table).withIndex("by_user", (q: any) => q.eq("userId", userId)).take(BATCH);
    for (const r of rows) await ctx.db.delete(table, r._id as any);
    if (rows.length) return false;
  }
  // Drinks before visits: a visit has no way to find its drinks once it's gone.
  const drinks = await ctx.db.query("visitDrinks").withIndex("by_user_time", (q) => q.eq("userId", userId)).take(BATCH);
  for (const r of drinks) await ctx.db.delete("visitDrinks", r._id);
  if (drinks.length) return false;
  const visits = await ctx.db.query("visits").withIndex("by_user_time", (q) => q.eq("userId", userId)).take(50);
  for (const visit of visits) {
    for (const r of await ctx.db.query("visitAttendees").withIndex("by_visit", (q) => q.eq("visitId", visit._id)).take(100)) await ctx.db.delete("visitAttendees", r._id);
    await ctx.db.delete("visits", visit._id);
  }
  if (visits.length) return false;
  // What others keep that points at them: buddy lists, nights out together, invitations, messages with their name.
  const fans = await ctx.db.query("friends").withIndex("by_friend", (q) => q.eq("friendId", userId)).take(BATCH);
  for (const r of fans) await ctx.db.delete("friends", r._id);
  if (fans.length) return false;
  const toasted = await ctx.db.query("cheers").withIndex("by_friend", (q) => q.eq("friendId", userId)).take(BATCH);
  for (const r of toasted) await ctx.db.delete("cheers", r._id);
  if (toasted.length) return false;
  const guests = await ctx.db.query("outings").withIndex("by_host", (q) => q.eq("hostId", userId)).take(BATCH);
  for (const r of guests) await ctx.db.delete("outings", r._id);
  if (guests.length) return false;
  const along = await ctx.db.query("visitAttendees").withIndex("by_user", (q) => q.eq("userId", userId)).take(BATCH);
  for (const r of along) {
    const visit = await ctx.db.get("visits", r.visitId);
    if (visit) await ctx.db.patch("visits", visit._id, { attendeeIds: visit.attendeeIds.filter((id) => id !== userId) });
    await ctx.db.delete("visitAttendees", r._id);
  }
  if (along.length) return false;
  const brought = await ctx.db.query("users").withIndex("by_invited_by", (q) => q.eq("invitedBy", userId)).take(BATCH);
  for (const r of brought) await ctx.db.patch("users", r._id, { invitedBy: undefined });
  if (brought.length) return false;
  const told = await ctx.db.query("notifications").withIndex("by_actor", (q) => q.eq("actor", username)).take(BATCH);
  for (const r of told) await ctx.db.delete("notifications", r._id);
  if (told.length) return false;
  // Crawls they made stay for everyone, without their name.
  const crawls = await ctx.db.query("crawls").withIndex("by_creator", (q) => q.eq("creatorId", userId)).take(BATCH);
  for (const r of crawls) await ctx.db.patch("crawls", r._id, { creatorId: undefined });
  return !crawls.length;
}

/** Clears a deleted account a batch at a time, so a long history fits. */
export const purge = internalMutation({
  args: { userId: v.id("users"), username: v.string() },
  handler: async (ctx, { userId, username }) => {
    if (await purgeBatch(ctx, userId, username)) await ctx.scheduler.runAfter(0, internal.account.purgeLists, { userId, table: "friendGroups", cursor: null });
    else await ctx.scheduler.runAfter(0, internal.account.purge, { userId, username });
    return null;
  },
});

/** Then takes them out of other people's groups and crawls (no index finds those), and removes the empty profile. */
export const purgeLists = internalMutation({
  args: { userId: v.id("users"), table: v.union(v.literal("friendGroups"), v.literal("userCrawls")), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { userId, table, cursor }) => {
    const page = { cursor, numItems: 500 };
    let next: { isDone: boolean; continueCursor: string };
    if (table === "friendGroups") {
      const r = await ctx.db.query("friendGroups").paginate(page);
      for (const g of r.page) if (g.friendIds.includes(userId)) await ctx.db.patch("friendGroups", g._id, { friendIds: g.friendIds.filter((id) => id !== userId) });
      next = r;
    } else {
      const r = await ctx.db.query("userCrawls").paginate(page);
      for (const c of r.page) if (c.attendeeIds.includes(userId)) await ctx.db.patch("userCrawls", c._id, { attendeeIds: c.attendeeIds.filter((id) => id !== userId) });
      next = r;
    }
    if (!next.isDone) await ctx.scheduler.runAfter(0, internal.account.purgeLists, { userId, table, cursor: next.continueCursor });
    else if (table === "friendGroups") await ctx.scheduler.runAfter(0, internal.account.purgeLists, { userId, table: "userCrawls", cursor: null });
    else if (await ctx.db.get("users", userId)) await ctx.db.delete("users", userId);
    return null;
  },
});
