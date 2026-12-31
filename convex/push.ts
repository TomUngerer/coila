/** The phones that get notifications, and what each one says there. The sending itself: pushSend.ts. */
import { EDITOR_CHANGES, GOLD_INVITES } from "./lib/caps";
import { atPlace } from "./lib/at";
import { opensAt } from "./lib/opens";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { env, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireMember } from "./lib/auth";

const MAX_PHONES = 10;
/** The browsers' own notification services. The server posts to the address a phone gives, so nothing else is taken. */
const SERVICES = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

/** The public half of the server's key, which a phone needs to register. Null: not set up on this server. */
export const key = query({ args: {}, returns: v.union(v.string(), v.null()), handler: async () => env.VAPID_PUBLIC_KEY ?? null });

export const register = mutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string() },
  returns: v.null(),
  handler: async (ctx, a) => {
    const me = await requireMember(ctx);
    if (!SERVICES.test(a.endpoint) || a.endpoint.length > 1000 || a.p256dh.length > 200 || a.auth.length > 100) throw new ConvexError({ code: "PHONE", message: "This browser can't get notifications." });
    const had = await ctx.db.query("pushDevices").withIndex("by_endpoint", (q) => q.eq("endpoint", a.endpoint)).first();
    if (had && had.userId === me._id && had.p256dh === a.p256dh && had.auth === a.auth) return null;
    if (had) await ctx.db.delete("pushDevices", had._id); // someone else used this phone before
    const mine = await ctx.db.query("pushDevices").withIndex("by_user", (q) => q.eq("userId", me._id)).take(50);
    for (const old of mine.slice(0, Math.max(0, mine.length - MAX_PHONES + 1))) await ctx.db.delete("pushDevices", old._id);
    await ctx.db.insert("pushDevices", { userId: me._id, ...a });
    return null;
  },
});

export const unregister = mutation({
  args: { endpoint: v.string() },
  returns: v.null(),
  handler: async (ctx, { endpoint }) => {
    const me = await requireMember(ctx);
    const had = await ctx.db.query("pushDevices").withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint)).first();
    if (had?.userId === me._id) await ctx.db.delete("pushDevices", had._id);
    return null;
  },
});

/** In the reader's language. The app's list says the same (settings of src/web/app/(user)/(me)/notifications.tsx). */
function words(n: Doc<"notifications">, fr: boolean) {
  const who = `@${n.actor}`, at = n.place ?? "";
  // The ones that aren't places: "at home", not "at Home".
  const where = at === "Home" ? (fr ? "à la maison" : "at home") : at === "Work" ? (fr ? "au boulot" : "at work") : at === "Away" ? (fr ? "ailleurs" : "somewhere else") : atPlace(at, fr);
  switch (n.actor || n.kind === "edit_ok" || n.kind === "edit_no" || n.kind === "cap" || n.kind === "gold" || n.kind === "editor" ? n.kind : undefined) {
    case "follow": return fr ? `${who} veut t'ajouter comme ami.` : `${who} wants to add you as a friend.`;
    case "buddies": return fr ? `${who} et toi, vous êtes maintenant amis !` : `You and ${who} are now friends!`;
    case "cheers": return fr ? `${who} te dit Santé !` : `${who} says Cheers!`;
    case "cheers_back": return fr ? `${who} te répond Santé !` : `${who} answers Cheers!`;
    case "with": return fr ? `${who} a indiqué être avec toi ${where}.` : `${who} checked in with you ${where}.`;
    case "join": return fr ? `${who} est en route vers ${at}` : `${who} is on the way to ${at}`;
    case "invite": return fr ? `${who} t'invite ${where}` : `${who} asked you to join them ${where}`;
    case "moved": return fr ? `${who} a changé d'endroit : rendez-vous ${where}` : `${who} has moved on: meet ${where}`;
    case "off": return fr ? `${who} annule : plus de rendez-vous ${where}` : `${who} called it off ${where}`;
    case "dropped": return fr ? `${who} ne vient finalement pas ${where}` : `${who} isn't coming ${where} after all`;
    case "there": return fr ? `${who} est ${where} !` : `${who} is ${where}!`;
    case "nearby": return fr ? `${who} prend un café (${n.drink}) ${where}, à ${n.metres} m de toi.` : `${who} is having a ${n.drink} ${where}, ${n.metres} m from you.`;
    case "review": return fr ? `${who} a proposé une modification pour ${at}.` : `${who} suggested a change to ${at}.`;
    case "edit_ok": return fr ? `Ta modification est en ligne. Merci ! ${at}` : `Your change is live. Thanks! ${at}`;
    case "cap": return fr ? `Ton grain est maintenant doré. Merci pour l'ajout : ${at}` : `Your bean is now gold. Thanks for adding: ${at}`;
    case "invited": return fr ? `${who} a rejoint Coilà grâce à toi, et vous êtes amis !` : `${who} joined Coilà thanks to you, and you're friends!`;
    case "gold": return fr ? `Tu as reçu le grain doré ! ${GOLD_INVITES} amis ont rejoint Coilà grâce à toi.` : `You've got the golden bean! ${GOLD_INVITES} friends joined Coilà thanks to you.`;
    case "editor": return fr ? "Tu as reçu le grain Coilà ! Tes corrections sont maintenant en ligne tout de suite." : "You've got the Coilà bean! Your corrections now go live straight away.";
    case "live_edit": return fr ? `${who} a modifié ${at}. C'est déjà en ligne.` : `${who} changed ${at}. It's already live.`;
    case "live_add": return fr ? `${who} a ajouté ${at}. C'est déjà en ligne.` : `${who} added ${at}. It's already live.`;
    case "editor_ask": return fr ? `${who} a ${EDITOR_CHANGES} modifications approuvées. Tu lui donnes le grain Coilà ?` : `${who} has ${EDITOR_CHANGES} approved changes. Do they get the Coilà bean?`;
    case "edit_no": return (fr ? `Ta modification n'a pas été acceptée : ${at}` : `Your suggested change wasn't approved: ${at}`) + (n.reason ? `. ${n.reason}` : "");
    default: return n.body;
  }
}

export const toSend = internalQuery({
  args: { id: v.id("notifications") },
  handler: async (ctx, { id }) => {
    const n = await ctx.db.get("notifications", id);
    const user = n && !n.deletedAt && !n.readAt && !n.seenAt ? await ctx.db.get("users", n.userId) : null;
    if (!n || !user) return null;
    const phones = await ctx.db.query("pushDevices").withIndex("by_user", (q) => q.eq("userId", user._id)).take(MAX_PHONES);
    // About right now: no use tomorrow.
    const tonight = n.kind === "invite" || n.kind === "moved" || n.kind === "off" || n.kind === "dropped" || n.kind === "there" || n.kind === "join" || n.kind === "nearby" || n.kind === "with";
    const to = opensAt({ kind: n.kind, actor: n.actor, place: n.placeNum, drink: n.drinkNum }, true) ?? "/notifications";
    return {
      phones: phones.map((p) => ({ id: p._id, endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } })),
      tonight,
      payload: JSON.stringify({ body: words(n, user.language === "fr" || user.language === "mrs"), url: `${to}${to.includes("?") ? "&" : "?"}note=${n._id}`, tag: String(n._id) }),
    };
  },
});

/** Phones that turned notifications off, or whose app is gone. */
export const forget = internalMutation({
  args: { ids: v.array(v.id("pushDevices")) },
  returns: v.null(),
  handler: async (ctx, { ids }) => {
    for (const id of ids) if (await ctx.db.get("pushDevices", id)) await ctx.db.delete("pushDevices", id);
    return null;
  },
});
