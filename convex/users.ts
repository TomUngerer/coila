import { ConvexError, v } from "convex/values";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import type { Id } from "./_generated/dataModel";
import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";

/** Called by Convex Auth when someone signs up: an empty profile to fill in. */
export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.union(v.literal("emailPassword"), v.literal("emailMagicLink")),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    return await ctx.db.insert("users", {});
  },
});

/**
 * The first time a Google account signs in. If its address is already confirmed on a Coilà account, that's whose it is;
 * otherwise an empty profile, with the name to start from. Its email is kept only if Google has checked it: setAccount
 * (people.ts) trusts it to make an admin.
 */
export const createGoogleUser = internalMutation({
  args: { method: v.object({ name: v.literal("google"), profile: vGoogleProfile }) },
  returns: v.id("users"),
  handler: async (ctx, { method: { profile } }): Promise<Id<"users">> => {
    const { email, emailVerified, hostedDomain, name } = profile;
    if (email && emailVerified) {
      const found = await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email });
      if (found.success) {
        const id = ctx.db.normalizeId("users", found.userId);
        // Google only answers for its own addresses: another one may have changed hands since it was checked.
        if (!id || !(hostedDomain || /@(gmail|googlemail)\.com$/i.test(email))) throw new ConvexError({ code: "USE_EMAIL", message: "Sign in with your email instead." });
        return id;
      }
      // Unsure whether there is one: better to try again than to end up with two.
      if (found.userError.error === "RATE_LIMITED") throw new ConvexError({ code: "RATE_LIMITED", message: "Too many tries. Wait a little." });
    }
    const [firstName, ...rest] = (name ?? "").trim().split(/\s+/);
    return await ctx.db.insert("users", { googleOnly: true, ...(email && emailVerified ? { email: email.trim().toLowerCase() } : {}), ...(firstName ? { firstName } : {}), ...(rest.length ? { lastName: rest.join(" ") } : {}) });
  },
});
