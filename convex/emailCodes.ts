/**
 * Six digits to type where you signed up, for when the email opens in another app or on another device: its link only
 * works in the browser that signed up. They stand for the link's own code, which does nothing without the secret that
 * browser keeps (the sign-in library checks both), so whoever reads the email alone gets nowhere.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";

/** As long as the link (the library's own limit). */
const LASTS = 3600_000;
/** Guesses for each email sent; the library limits how many are sent. */
const TRIES = 5;
const clean = (email: string) => email.trim().toLowerCase();

/** Evenly spread, unlike a plain remainder. */
function sixDigits() {
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= 4_294_000_000);
  return String(n[0] % 1_000_000).padStart(6, "0");
}

/** For a sign-up email about to leave: its digits. The last email's stop working. */
export async function digitsFor(ctx: MutationCtx, to: string, code: string) {
  const email = clean(to);
  for (const old of await ctx.db.query("emailCodes").withIndex("by_email", (q) => q.eq("email", email)).take(10)) await ctx.db.delete("emailCodes", old._id);
  const digits = sixDigits();
  const id = await ctx.db.insert("emailCodes", { email, digits, code, tries: 0 });
  await ctx.scheduler.runAfter(LASTS, internal.emailCodes.forget, { id });
  return digits;
}

export const forget = internalMutation({
  args: { id: v.id("emailCodes") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    if (await ctx.db.get("emailCodes", id)) await ctx.db.delete("emailCodes", id);
    return null;
  },
});

/** What was typed: the link's code when it's right. `left`: how many tries remain; none means a new email is needed. */
export const redeem = mutation({
  args: { email: v.string(), digits: v.string() },
  returns: v.object({ code: v.union(v.string(), v.null()), left: v.number() }),
  handler: async (ctx, { email, digits }) => {
    const row = await ctx.db.query("emailCodes").withIndex("by_email", (q) => q.eq("email", clean(email))).first();
    if (!row || row.tries >= TRIES || Date.now() - row._creationTime > LASTS) return { code: null, left: 0 };
    if (row.digits === digits) return { code: row.code, left: TRIES };
    await ctx.db.patch("emailCodes", row._id, { tries: row.tries + 1 });
    return { code: null, left: TRIES - row.tries - 1 };
  },
});
