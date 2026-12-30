/**
 * Every auth email passes through here, and gets Coilà's look (lib/emails.ts). Normally it goes straight on to
 * Resend; on a local dev backend with DEV_EMAIL_INBOX=1 it is stored in
 * devEmails instead, so sign-up can be tested without sending mail.
 */
import { v } from "convex/values";
import { components } from "./_generated/api";
import { dress, type Lang } from "./lib/emails";
import { env, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";

/** The language on the account with that address. Without one, the screen's, which its link carries (auth.ts). */
async function langOf(ctx: MutationCtx, email: { to?: string[]; text?: string }): Promise<Lang> {
  const to = email.to?.[0];
  const found = to ? await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email: to }) : null;
  const id = found?.success ? ctx.db.normalizeId("users", found.userId) : null;
  const saved = id ? (await ctx.db.get(id))?.language : undefined;
  if (saved === "mrs") return "fr";
  return saved ?? (/[?&]lang=en\b/.test(email.text ?? "") ? "en" : "fr");
}

export const send = internalMutation({
  args: v.any(),
  handler: async (ctx, raw) => {
    const args = { ...raw, ...dress(raw, env.SITE_URL ?? "https://coila.app", await langOf(ctx, raw)) };
    if (env.DEV_EMAIL_INBOX === "1") {
      await ctx.db.insert("devEmails", { to: args.to, subject: args.subject, text: args.text, html: args.html });
      return "dev-inbox" as any;
    }
    return await ctx.runMutation(components.resend.lib.sendEmail, args);
  },
});

/** The newest caught email's links (dev only). */
export const latest = internalQuery({
  args: {},
  handler: async (ctx) => {
    const e = await ctx.db.query("devEmails").order("desc").first();
    if (!e) return null;
    const body = `${e.text ?? ""} ${e.html ?? ""}`;
    return { to: e.to, subject: e.subject, links: [...new Set(body.match(/https?:\/\/[^\s"'<>]+/g) ?? [])] };
  },
});
