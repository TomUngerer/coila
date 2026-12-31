/**
 * Profiles, follows ("friends"), friend groups and notifications:
 * api/me, api/users, api/friends and api/groups in the app.
 */
import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { GOLD_INVITES, hasCoilaCap } from "./lib/caps";
import { areBuddies, broughtIn } from "./lib/buddies";
import { getMember, requireMember } from "./lib/auth";
import { notify } from "./lib/notify";
import { byNum, iso, mustNum, nextNum } from "./lib/ids";
import { gender, language } from "./schema";

async function imageUrl(ctx: QueryCtx, u: Doc<"users">) {
  if (u.imageId) return (await ctx.storage.getUrl(u.imageId)) ?? null;
  return null;
}

/** useMe. `needsProfile` while sign-up hasn't been finished. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    if (id === null) return null;
    const u = await ctx.db.get("users", id);
    if (!u) return null;
    return {
      user_id: u._id,
      // Sign-in keeps the confirmed address; the profile only has what sign-up typed, if anything.
      email: (await ctx.runQuery(components.authEmail.verifiedEmails.getPrimaryEmail, { userId: u._id })) ?? u.email ?? null,
      username: u.username ?? null,
      f_name: u.firstName ?? "",
      l_name: u.lastName ?? "",
      created_at: iso(u._creationTime),
      image: u.imageId ?? null,
      avatar: await imageUrl(ctx, u),
      gender: u.gender ?? null,
      dob: u.dob ?? null,
      language: u.language ?? "en",
      city: u.city ?? "mrs",
      needsProfile: u.username === undefined,
      isAdmin: !!u.isAdmin,
      canEdit: !u.noEdits || !!u.isAdmin,
      nearbyAlerts: u.nearbyAlerts !== false,
      ninja: !!u.ninja,
      welcome: !!u.welcome,
      googleOnly: !!u.googleOnly,
    };
  },
});

const USERNAME = /^[a-z0-9_.]{3,20}$/;

/** Profile fields the app writes (sign-up and Settings), snake_case as in Supabase. */
const profileInput = {
  username: v.optional(v.string()),
  f_name: v.optional(v.string()),
  l_name: v.optional(v.string()),
  dob: v.optional(v.union(v.string(), v.null())),
  gender: v.optional(v.union(gender, v.null())),
  language: v.optional(language),
  city: v.optional(v.string()),
  nearby_alerts: v.optional(v.boolean()),
  ninja: v.optional(v.boolean()),
  welcome: v.optional(v.boolean()),
  image: v.optional(v.union(v.id("_storage"), v.null())),
  email: v.optional(v.string()),
};

export const updateMe = mutation({
  args: { updates: v.object(profileInput) },
  handler: async (ctx, { updates: a }) => {
    const id = await getAuthUserId(ctx);
    if (id === null) throw new ConvexError({ code: "NOT_SIGNED_IN", message: "Sign in first." });
    const u = (await ctx.db.get("users", id))!;
    const patch: Partial<Doc<"users">> = {};
    if (a.username !== undefined) {
      const username = a.username.trim().toLowerCase();
      if (!USERNAME.test(username)) {
        throw new ConvexError({ code: "USERNAME", message: "Usernames are 3–20 letters, numbers, dots or underscores." });
      }
      const taken = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", username)).first();
      if (taken && taken._id !== id) throw new ConvexError({ code: "USERNAME_TAKEN", message: "That username is taken." });
      patch.username = username;
      if (u.userNumber === undefined) patch.userNumber = await nextUserNumber(ctx);
      if (u.username === undefined) {
        patch.welcome = true;
        await hailFromFounder(ctx, id, username);
      }
    }
    if (a.f_name !== undefined) patch.firstName = a.f_name.trim();
    if (a.l_name !== undefined) patch.lastName = a.l_name.trim();
    if (a.dob !== undefined) patch.dob = a.dob ?? undefined;
    if (a.gender !== undefined) patch.gender = a.gender ?? undefined;
    if (a.language !== undefined) patch.language = a.language;
    if (a.city !== undefined) patch.city = a.city;
    if (a.nearby_alerts !== undefined) {
      patch.nearbyAlerts = a.nearby_alerts;
      if (!a.nearby_alerts) patch.lastPos = undefined; // off: forget where they were
    }
    if (a.ninja !== undefined) patch.ninja = a.ninja;
    if (a.welcome !== undefined) patch.welcome = a.welcome || undefined;
    if (a.email !== undefined && u.email === undefined && !u.googleOnly) patch.email = a.email.trim().toLowerCase();
    if (a.image !== undefined) {
      if (u.imageId && u.imageId !== a.image) await ctx.storage.delete(u.imageId);
      patch.imageId = a.image ?? undefined;
    }
    await ctx.db.patch("users", id, patch);
    return null;
  },
});

/**
 * Where the app is now, for "a buddy is drinking near you". Rounded to ~100 m and only
 * the latest is kept; nothing is stored when signed out or with the alerts off.
 */
export const reportPosition = mutation({
  args: { lat: v.number(), lng: v.number() },
  handler: async (ctx, { lat, lng }) => {
    const self = await getMember(ctx);
    if (!self || self.nearbyAlerts === false) return null;
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
    const pos = { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000, at: Date.now() };
    const was = self.lastPos;
    // Same spot within 5 minutes: no write.
    if (was && was.lat === pos.lat && was.lng === pos.lng && pos.at - was.at < 5 * 60_000) return null;
    await ctx.db.patch("users", self._id, { lastPos: pos });
    return null;
  },
});

/**
 * Like Tom on MySpace: the founder asks everyone who signs up to be buddies. Theirs to accept: buddies see where
 * you are. Only while that account is an admin: whoever else held the username would get everyone.
 */
const FOUNDER = "tom";
async function hailFromFounder(ctx: MutationCtx, id: Id<"users">, username: string) {
  if (username === FOUNDER) return;
  const founder = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", FOUNDER)).first();
  if (!founder?.isAdmin) return;
  const has = await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", founder._id).eq("friendId", id)).first();
  if (!has) await ctx.db.insert("friends", { userId: founder._id, friendId: id });
  await notify(ctx, { userId: id, body: `@${FOUNDER} wants to buddy up with you.`, kind: "follow", actor: FOUNDER });
}

/**
 * Staff changes to an account, from the CLI only: admin on/off (edit drinks, places,
 * featured crawls), their edits stopped or not (noEdits), a new username, a new name.
 * Found by `email`, the one they confirmed, or by `username`. Making an admin takes the email: a username can change
 * hands, and the email on the profile itself (users.email) is only checked for someone who came with Google.
 * `npx convex run people:setAccount '{"email":"…","isAdmin":true,"newUsername":"…","f_name":"…","l_name":"…"}'`
 */
export const setAccount = internalMutation({
  args: { email: v.optional(v.string()), username: v.optional(v.string()), isAdmin: v.optional(v.boolean()), noEdits: v.optional(v.boolean()), newUsername: v.optional(v.string()), f_name: v.optional(v.string()), l_name: v.optional(v.string()) },
  handler: async (ctx, a) => {
    if ((a.email === undefined) === (a.username === undefined)) throw new ConvexError({ code: "WHO", message: "Give an email or a username, not both." });
    if (a.isAdmin && a.email === undefined) throw new ConvexError({ code: "ADMIN_BY_EMAIL", message: "Making an admin takes their confirmed email." });
    let u: Doc<"users"> | null = null;
    if (a.email !== undefined) {
      const found = await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email: a.email.trim() });
      if (!found.success && found.userError.error === "RATE_LIMITED") throw new ConvexError({ code: "RATE_LIMITED", message: "Too many tries. Wait a little." });
      const id = found.success ? ctx.db.normalizeId("users", found.userId) : null;
      u = id && (await ctx.db.get("users", id));
      // Came with Google: the address Google checked, which the app can't write (updateMe).
      if (!u) {
        for (const email of new Set([a.email.trim(), a.email.trim().toLowerCase()])) {
          u ??= await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).filter((q) => q.eq(q.field("googleOnly"), true)).first();
        }
      }
    } else {
      u = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", a.username!.trim().toLowerCase())).first();
    }
    if (!u) throw new ConvexError({ code: "NOT_FOUND", message: a.email !== undefined ? "No account has confirmed that email." : `No user @${a.username}.` });
    const patch: Partial<Doc<"users">> = {};
    if (a.isAdmin !== undefined) patch.isAdmin = a.isAdmin;
    if (a.noEdits !== undefined) patch.noEdits = a.noEdits || undefined;
    if (a.newUsername !== undefined) {
      const name = a.newUsername.trim().toLowerCase();
      if (!USERNAME.test(name)) throw new ConvexError({ code: "USERNAME", message: "Usernames are 3–20 letters, numbers, dots or underscores." });
      const taken = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", name)).first();
      if (taken && taken._id !== u._id) throw new ConvexError({ code: "USERNAME_TAKEN", message: "That username is taken." });
      patch.username = name;
    }
    if (a.f_name !== undefined) patch.firstName = a.f_name.trim();
    if (a.l_name !== undefined) patch.lastName = a.l_name.trim();
    await ctx.db.patch("users", u._id, patch);
    const out = (await ctx.db.get("users", u._id))!;
    return { username: out.username, f_name: out.firstName, l_name: out.lastName, isAdmin: !!out.isAdmin };
  },
});

async function nextUserNumber(ctx: QueryCtx) {
  const last = await ctx.db.query("users").order("desc").take(200);
  return Math.max(0, ...last.map((x) => x.userNumber ?? 0)) + 1;
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    if (id === null) throw new ConvexError({ code: "NOT_SIGNED_IN", message: "Sign in first." });
    return await ctx.storage.generateUploadUrl();
  },
});

export const isAdmin = query({
  args: {},
  handler: async (ctx) => !!(await getMember(ctx))?.isAdmin,
});

/** useAvatar: photo URL, or initials as a placeholder. */
export const avatar = query({
  args: { userId: v.union(v.id("users"), v.null()) },
  handler: async (ctx, args) => {
    if (!args.userId || !(await getMember(ctx))) return null;
    const u = await ctx.db.get("users", args.userId);
    if (!u) return null;
    return { avatar: await imageUrl(ctx, u), placeholder: `${u.firstName?.[0] ?? ""}${u.lastName?.[0] ?? ""}` };
  },
});

const person = (u: Doc<"users">) => ({ user_id: u._id, f_name: u.firstName ?? "", l_name: u.lastName ?? "", username: u.username ?? "", editor: hasCoilaCap(u) });

export const user = query({
  args: { username: v.union(v.string(), v.null()), code: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!args.username || !(await getMember(ctx))) return null;
    // `code`: from an invite link. It finds them even if they've changed their username since; one they've replaced
    // is an ordinary link to the username.
    const host = args.code ? await ctx.db.query("users").withIndex("by_invite", (q) => q.eq("inviteCode", args.code)).first() : null;
    const u = host?.username ? host : await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", args.username!.toLowerCase())).first();
    if (!u) return null;
    return { invites: u === host, user_id: u._id, username: u.username!, f_name: u.firstName ?? "", l_name: u.lastName ?? "", created_at: iso(u._creationTime) };
  },
});

/** Who an invite link is from, for someone with no account yet. Only with the link's own code: a username alone says nothing. */
export const inviter = query({
  args: { code: v.string() },
  returns: v.union(v.null(), v.object({ username: v.string(), f_name: v.string(), avatar: v.union(v.string(), v.null()) })),
  handler: async (ctx, { code }) => {
    const u = code.length < 12 ? null : await ctx.db.query("users").withIndex("by_invite", (q) => q.eq("inviteCode", code)).first();
    return u?.username ? { username: u.username, f_name: u.firstName ?? "", avatar: (await imageUrl(ctx, u)) ?? null } : null;
  },
});

/** Lowercase, no accents, no spaces: "Léa Martin" is found by "leam". As normalizeString in the app. */
const plain = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "");
const FOUND = 20;

/**
 * Looking someone up by name or username, two letters at least. Nobody gets the whole list of members: only the closest
 * matches, whose name or username starts with it first.
 */
export const findPeople = query({
  args: { text: v.string() },
  handler: async (ctx, args) => {
    const self = await getMember(ctx);
    const text = plain(args.text.slice(0, 60)).replace(/^@/, "");
    if (!self || text.length < 2) return [];
    const found: { u: Doc<"users">; first: boolean }[] = [];
    for (const u of await ctx.db.query("users").take(5000)) {
      if (u.username === undefined || u._id === self._id) continue;
      const names = [u.username, `${u.firstName ?? ""}${u.lastName ?? ""}`, u.lastName ?? ""].map(plain);
      if (names.some((n) => n.includes(text))) found.push({ u, first: names.some((n) => n.startsWith(text)) });
    }
    return found
      .sort((a, b) => Number(b.first) - Number(a.first) || a.u.username!.localeCompare(b.u.username!))
      .slice(0, FOUND)
      .map(({ u }) => person(u));
  },
});

/** The names of people a screen already shows: who was on a visit, who's picked, who you opened lately. */
export const named = query({
  args: { ids: v.array(v.id("users")) },
  handler: async (ctx, args) => {
    if (!(await getMember(ctx))) return [];
    const rows = await Promise.all([...new Set(args.ids)].slice(0, 100).map((id) => ctx.db.get("users", id)));
    return rows.filter((u) => u?.username !== undefined).map((u) => person(u!));
  },
});

/** Only for a phone still on a version from before findPeople, which asks for every member: it gets you and your buddies. */
export const userList = query({
  args: {},
  handler: async (ctx) => {
    const self = await getMember(ctx);
    if (!self) return [];
    const out = [person(self)];
    for (const r of await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", self._id)).take(1000)) {
      const u = (await areBuddies(ctx, self._id, r.friendId)) ? await ctx.db.get("users", r.friendId) : null;
      if (u?.username !== undefined) out.push(person(u));
    }
    return out;
  },
});

/** Sign-up checks: is this username taken? (Never lists everyone's emails.) */
export const usernameTaken = query({
  args: { username: v.string() },
  handler: async (ctx, args) =>
    (await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", args.username.trim().toLowerCase())).first()) !== null,
});

// ------------------------------------------------------------- follows

async function mini(ctx: QueryCtx, id: Id<"users">) {
  const u = await ctx.db.get("users", id);
  return { user_id: id, username: u?.username ?? "", f_name: u?.firstName ?? "", l_name: u?.lastName ?? "", editor: !!u && hasCoilaCap(u) };
}

/** useUserRelationships: "friends" = who they said yes to; "followers" = who said yes to them. Someone else's: only the buddies. */
export const relationships = query({
  args: { userId: v.union(v.id("users"), v.null()), type: v.union(v.literal("friends"), v.literal("followers")) },
  handler: async (ctx, args) => {
    const self = await getMember(ctx);
    if (!args.userId || !self) return [];
    const rows =
      args.type === "friends"
        ? await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", args.userId!)).take(1000)
        : await ctx.db.query("friends").withIndex("by_friend", (q) => q.eq("friendId", args.userId!)).take(1000);
    const out = [];
    for (const r of rows) {
      const other = args.type === "friends" ? r.friendId : r.userId;
      if (args.userId !== self._id && !(await areBuddies(ctx, r.friendId, r.userId))) continue;
      out.push({ id: r._id, created_at: iso(r._creationTime), user_id: other, user: await mini(ctx, other) });
    }
    return out;
  },
});

/** Joined with an invite, not just opened one: the account is no older than this. */
const JUST_JOINED = 24 * 3600_000;

/** Someone they invited is now a friend: with enough of them, the golden bean. */
async function reward(ctx: MutationCtx, host: Doc<"users">) {
  if (host.goldBean || (await broughtIn(ctx, host._id)) < GOLD_INVITES) return;
  await ctx.db.patch("users", host._id, { goldBean: Date.now() });
  await notify(ctx, { userId: host._id, kind: "gold", body: `${GOLD_INVITES} friends joined Coilà thanks to you. The golden bean is yours!` });
}

/**
 * Ask someone to be buddies, or say yes to them. `code`: from their own invite link, which is their yes in advance,
 * so you're buddies at once. `ask`: from an invite picture, which only asks.
 */
export const follow = mutation({
  args: { friendId: v.id("users"), code: v.optional(v.string()), ask: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    if (self._id === args.friendId) return null;
    const other = await ctx.db.get("users", args.friendId);
    if (!other) return null;
    const row = (a: Id<"users">, b: Id<"users">) => ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", a).eq("friendId", b)).first();
    const mine = await row(self._id, other._id);
    let theirs = !!(await row(other._id, self._id));
    if (mine && theirs) return { friends: true };
    const invited = !!args.code && other.inviteCode === args.code;
    if (!theirs && invited) {
      await ctx.db.insert("friends", { userId: other._id, friendId: self._id });
      theirs = true;
    } else if (mine) return { friends: false };
    if (!mine) await ctx.db.insert("friends", { userId: self._id, friendId: other._id });
    // Just signed up, and from their invite: it counts for whoever sent it, once they're friends.
    const brought = (invited || !!args.ask) && !self.invitedBy && Date.now() - self._creationTime < JUST_JOINED;
    if (brought) await ctx.db.patch("users", self._id, { invitedBy: other._id });
    await notify(ctx, theirs && brought
      ? { userId: other._id, body: `@${self.username} joined Coilà with your link and is now your buddy.`, kind: "invited", actor: self.username }
      : theirs
      ? { userId: other._id, body: `You and @${self.username} are buddies.`, kind: "buddies", actor: self.username }
      : { userId: other._id, body: `@${self.username} wants to buddy up with you.`, kind: "follow", actor: self.username });
    if (theirs && (brought || self.invitedBy === other._id)) await reward(ctx, other);
    if (theirs && other.invitedBy === self._id) await reward(ctx, self);
    return { friends: theirs };
  },
});

/** No thanks: their question goes away, and they aren't told. */
export const decline = mutation({
  args: { friendId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    const row = await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", args.friendId).eq("friendId", self._id)).first();
    if (row) await ctx.db.delete("friends", row._id);
    return null;
  },
});

/** Your invite link's code. `fresh` is used when you have none yet, or to replace it (`renew`): the old links then only ask. */
export const inviteCode = mutation({
  args: { fresh: v.string(), renew: v.optional(v.boolean()) },
  returns: v.string(),
  handler: async (ctx, { fresh, renew }) => {
    const self = await requireMember(ctx);
    if (self.inviteCode && !renew) return self.inviteCode;
    if (!/^[A-Za-z0-9]{12,40}$/.test(fresh)) throw new ConvexError({ code: "CODE", message: "Couldn't make the link. Try again." });
    await ctx.db.patch("users", self._id, { inviteCode: fresh });
    return fresh;
  },
});

/** Take back your question, or stop being buddies: for both, or theirs would turn into a request. */
export const unfollow = mutation({
  args: { friendId: v.id("users") },
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    for (const [a, b] of [[self._id, args.friendId], [args.friendId, self._id]] as const) {
      for (const row of await ctx.db.query("friends").withIndex("by_user", (q) => q.eq("userId", a).eq("friendId", b)).take(10)) await ctx.db.delete("friends", row._id);
    }
    return null;
  },
});

// -------------------------------------------------------- friend groups

const groupShape = (g: Doc<"friendGroups">) => ({
  id: g.num,
  created_at: iso(g._creationTime),
  user_id: g.userId,
  friend_ids: g.friendIds as string[],
  title: g.title,
});

export const groupsByUser = query({
  args: { userId: v.union(v.id("users"), v.null()) },
  handler: async (ctx, args) => {
    const self = await getMember(ctx);
    if (!args.userId || !self || self._id !== args.userId) return [];
    const rows = await ctx.db.query("friendGroups").withIndex("by_user", (q) => q.eq("userId", args.userId!)).take(200);
    return rows.map(groupShape);
  },
});

export const group = query({
  args: { id: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    const self = await getMember(ctx);
    const g = await byNum(ctx, "friendGroups", args.id);
    return g && self && g.userId === self._id ? groupShape(g) : null;
  },
});

export const insertGroup = mutation({
  args: { title: v.string(), friend_ids: v.array(v.id("users")) },
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    const title = args.title.trim();
    if (!title) throw new ConvexError({ code: "TITLE", message: "Give the group a name." });
    const num = await nextNum(ctx, "friendGroups");
    await ctx.db.insert("friendGroups", { num, userId: self._id, title, friendIds: args.friend_ids });
    return [{ id: num }];
  },
});

export const updateGroup = mutation({
  args: { id: v.number(), title: v.optional(v.string()), friend_ids: v.optional(v.array(v.id("users"))) },
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    const g = await mustNum(ctx, "friendGroups", args.id);
    if (g.userId !== self._id) throw new ConvexError({ code: "NOT_YOURS", message: "That group isn't yours." });
    await ctx.db.patch("friendGroups", g._id, {
      ...(args.title !== undefined ? { title: args.title.trim() } : {}),
      ...(args.friend_ids !== undefined ? { friendIds: args.friend_ids } : {}),
    });
    return null;
  },
});

export const deleteGroup = mutation({
  args: { id: v.number() },
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    const g = await mustNum(ctx, "friendGroups", args.id);
    if (g.userId === self._id) await ctx.db.delete("friendGroups", g._id);
    return null;
  },
});

// -------------------------------------------------------- notifications

export const notifications = query({
  args: {},
  handler: async (ctx) => {
    const self = await getMember(ctx);
    if (!self) return [];
    const rows = await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", self._id)).order("desc").take(100);
    // "@mate is having a…" says where they were: gone while that mate is a ninja.
    const ninjas = new Set<string>();
    const ids = new Map<string, Id<"users">>();
    for (const name of new Set(rows.flatMap((n) => (n.actor && (n.kind === "nearby" || n.kind === "follow" || n.kind === "cheers" || n.kind === "cheers_back") ? [n.actor] : [])))) {
      const u = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", name)).first();
      if (u) ids.set(name, u._id);
      if (u?.ninja) ninjas.add(name);
    }
    return rows.filter((n) => n.deletedAt === undefined && !(n.kind === "nearby" && n.actor && ninjas.has(n.actor))).map((n) => ({ id: n._id, body: n.body, kind: n.kind ?? null, actor: n.actor ?? null, actor_id: (n.actor && ids.get(n.actor)) ?? null, place: n.place ?? null, place_id: n.placeNum ?? null, drink: n.drink ?? null, drink_id: n.drinkNum ?? null, reason: n.reason ?? null, cap: n.cap ?? null, metres: n.metres ?? null, created_at: iso(n._creationTime), read: n.readAt !== undefined, seen: n.seenAt !== undefined || n.readAt !== undefined }));
  },
});

/** Yours only. A "drinking near you" one stays as a mark, hidden: it's what stops a second alert for the same visit (visits.ts). */
export const deleteNotification = mutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    const n = await ctx.db.get("notifications", args.id);
    if (!n || n.userId !== self._id) return null;
    if (n.kind === "nearby") await ctx.db.patch("notifications", n._id, { deletedAt: Date.now(), readAt: n.readAt ?? Date.now() });
    else await ctx.db.delete("notifications", n._id);
    return null;
  },
});

/** Opening Notifications: the bell's dot goes. What hasn't been opened stays unread. */
export const seeNotifications = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const self = await requireMember(ctx);
    const rows = await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", self._id)).order("desc").take(100);
    const now = Date.now();
    for (const n of rows) if (n.seenAt === undefined && n.readAt === undefined) await ctx.db.patch("notifications", n._id, { seenAt: now });
    return null;
  },
});

/** One was opened, in the list or on the phone. A string: it can come from an address. */
export const readNotification = mutation({
  args: { id: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const self = await requireMember(ctx);
    const id = ctx.db.normalizeId("notifications", args.id);
    const n = id && (await ctx.db.get("notifications", id));
    if (n && n.userId === self._id && n.readAt === undefined) await ctx.db.patch("notifications", n._id, { readAt: Date.now() });
    return null;
  },
});

/** Put back with the unread ones, to come back to. They've seen it, so no dot on the bell. */
export const unreadNotification = mutation({
  args: { id: v.id("notifications") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const self = await requireMember(ctx);
    const n = await ctx.db.get("notifications", id);
    if (n && n.userId === self._id && n.readAt !== undefined) await ctx.db.patch("notifications", id, { readAt: undefined, seenAt: n.seenAt ?? Date.now() });
    return null;
  },
});

/** "Mark all as read". Copies of the app from before 30/12/2026 call it on opening the list. */
export const markNotificationsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const self = await requireMember(ctx);
    const rows = await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", self._id)).order("desc").take(100);
    const now = Date.now();
    for (const n of rows) if (n.readAt === undefined) await ctx.db.patch("notifications", n._id, { readAt: now });
    return null;
  },
});

/** Copies of the app from before 28/12/2026 ask for every username. They no longer get them: saving a taken one is refused anyway (updateMe). */
export const allUsernames = query({
  args: {},
  returns: v.array(v.string()),
  handler: async () => [],
});
