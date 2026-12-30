"use node";
import { v } from "convex/values";
import { sendNotification } from "web-push";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { env, internalAction } from "./_generated/server";

/** Sends one notification to its reader's phones, and drops the phones that are gone. */
export const send = internalAction({
  args: { id: v.id("notifications") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const publicKey = env.VAPID_PUBLIC_KEY, privateKey = env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) return null;
    const what = await ctx.runQuery(internal.push.toSend, { id });
    if (!what) return null;
    const gone: Id<"pushDevices">[] = [];
    await Promise.all(what.phones.map(async (p) => {
      try {
        await sendNotification({ endpoint: p.endpoint, keys: p.keys }, what.payload, {
          vapidDetails: { subject: "https://coila.app", publicKey, privateKey },
          TTL: what.tonight ? 4 * 3600 : 24 * 3600,
          urgency: what.tonight ? "high" : "normal",
          timeout: 10_000,
        });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(p.id);
        else console.error("Notification not sent", new URL(p.endpoint).host, status ?? (e as Error).message);
      }
    }));
    if (gone.length) await ctx.runMutation(internal.push.forget, { ids: gone });
    return null;
  },
});
