import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { getMember } from "./auth";

/** A row in `friends` is one person's yes. Buddies: both said it. */
const saidYes = async (ctx: QueryCtx, who: Id<"users">, to: Id<"users">) =>
  !!(await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", who).eq("friendId", to)).first());
export const areBuddies = async (ctx: QueryCtx, a: Id<"users">, b: Id<"users">) => (await saidYes(ctx, a, b)) && (await saidYes(ctx, b, a));

/** How many people who joined from their invite are their friends now. */
export async function broughtIn(ctx: QueryCtx, userId: Id<"users">) {
  let n = 0;
  for (const guest of await ctx.db.query("users").withIndex("by_invited_by", (q) => q.eq("invitedBy", userId)).take(50)) if (await areBuddies(ctx, userId, guest._id)) n++;
  return n;
}

/**
 * What the signed-in person may see. A visit says where someone is, what they drink and with whom: only for them, for
 * their buddies, and for whoever was there with them. A hidden one is theirs alone, as is every one of someone in ninja
 * mode. Signed out: nothing.
 * Every query that returns visits, or anything made from them, goes through here.
 */
export async function viewer(ctx: QueryCtx) {
  const me = await getMember(ctx);
  const known = new Map<Id<"users">, Promise<boolean>>();
  const knows = (id: Id<"users">) => {
    if (!me) return Promise.resolve(false);
    if (!known.has(id)) known.set(id, areBuddies(ctx, me._id, id));
    return known.get(id)!;
  };
  const ninjas = new Map<Id<"users">, Promise<boolean>>();
  const isNinja = (id: Id<"users">) => {
    if (!ninjas.has(id)) ninjas.set(id, ctx.db.get("users", id).then((u) => !!u?.ninja));
    return ninjas.get(id)!;
  };
  const sees = async (visit: Doc<"visits">) =>
    !!me && (visit.userId === me._id || (!visit.isPrivate && !(await isNinja(visit.userId)) && (visit.attendeeIds.includes(me._id) || (await knows(visit.userId)))));
  /** Who was there, as far as they may know: whoever made the visit knows, the others don't hear of a ninja. */
  const company = async (visit: Doc<"visits">) => {
    if (visit.userId === me?._id) return visit.attendeeIds;
    const out = [];
    for (const id of visit.attendeeIds) if (id === me?._id || !(await isNinja(id))) out.push(id);
    return out;
  };
  return { me, knows, sees, company };
}
