/**
 * Corrections to places and drinks. An admin's go live at once; anyone else's wait here until an admin approves them.
 * An editor's go live at once too, but for a place's name and address, and are listed here to look over. An admin makes
 * someone an editor by giving them the Coilà bean (setEditor), and is asked to when enough of their changes were approved.
 * What members add (a new place or drink) shows straight away, and is listed here too, to look over.
 */
import { ConvexError, v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { drinkFields } from "./catalog";
import { getMember, requireAdmin, requireEditor } from "./lib/auth";
import { EDITOR_CHANGES } from "./lib/caps";
import { notify, notifyAdmins, tellLive } from "./lib/notify";
import { byNum, iso, nameIn } from "./lib/ids";
import { editKind, editValue } from "./schema";
import { addHours, locationFields } from "./places";

type Kind = Infer<typeof editKind>;
type Value = Infer<typeof editValue>;
type Hours = { days: number[]; open_time: string; close_time: string }[];
type Values = Record<string, Value>;

/** How many places and drinks one person can have waiting. */
const MAX_WAITING = 10;
const PLACE_TEXT = ["name", "address", "postcode", "city", "wifi", "website", "instagram"] as const;

/** What still waits for an admin when it's an editor who changes it. */
const HELD = ["name", "address", "postcode", "city", "latitude", "longitude"];

const bad = (message: string) => new ConvexError({ code: "BAD_EDIT", message });

// ------------------------------------------------------- what's there now

async function hoursOf(ctx: QueryCtx, locationId: Id<"locations">): Promise<Hours> {
  const rows = await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", locationId)).take(50);
  return rows.map((h) => ({ days: h.days, open_time: h.openTime, close_time: h.closeTime }));
}

async function find(ctx: QueryCtx, kind: Kind, num: number) {
  return kind === "place" ? await byNum(ctx, "locations", num) : await byNum(ctx, "drinks", num);
}

const numsOf = async (ctx: QueryCtx, ids: Id<"attributes">[]) =>
  (await Promise.all(ids.map((id) => ctx.db.get("attributes", id)))).flatMap((a) => (a ? [a.num] : []));

/** Everything a form can change, as the form sends it. Null when it's gone. */
async function valuesOf(ctx: QueryCtx, kind: Kind, num: number): Promise<Values | null> {
  if (kind === "place") {
    const l = await byNum(ctx, "locations", num);
    if (!l || l.special) return null;
    const type = l.typeId ? await ctx.db.get("locationTypes", l.typeId) : null;
    const text = Object.fromEntries(PLACE_TEXT.map((k) => [k, l[k] ?? null]));
    return {
      ...text, type: type?.num ?? null, latitude: l.latitude ?? null, longitude: l.longitude ?? null,
      attributes: await numsOf(ctx, l.attributeIds),
      opening: await hoursOf(ctx, l._id),
    };
  }
  const d = await byNum(ctx, "drinks", num);
  if (!d) return null;
  const type = d.typeId ? await ctx.db.get("drinkTypes", d.typeId) : null;
  return { name: d.name, type: type?.num ?? null, attributes: await numsOf(ctx, d.attributeIds) };
}

const isNumbers = (x: Value): x is number[] => Array.isArray(x) && x.every((n) => typeof n === "number");
const isHours = (x: Value): x is Hours => Array.isArray(x) && x.every((h) => typeof h === "object");

/** "18:00:00" and "18:00" are the same time, and the order of the rows (or amenities) doesn't matter. */
const plain = (x: Value) => JSON.stringify(isNumbers(x) ? [...x].sort((a, b) => a - b) : isHours(x)
  ? x.map((h) => [[...h.days].sort((a, b) => a - b), h.open_time.slice(0, 5), h.close_time.slice(0, 5)]).map((h) => JSON.stringify(h)).sort()
  : x);
const same = (a: Value, b: Value) => plain(a) === plain(b);

/** Only what the forms send, and only values that make sense: this ends up on a page everyone sees. */
async function clean(ctx: QueryCtx, kind: Kind, field: string, x: Value): Promise<Value> {
  if (field === "opening") {
    if (!isHours(x) || x.length > 14) throw bad("Those hours don't look right.");
    for (const h of x) {
      const time = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
      if (!h.days.length || h.days.some((d) => !Number.isInteger(d) || d < 1 || d > 7) || !time.test(h.open_time) || !time.test(h.close_time)) throw bad("Those hours don't look right.");
    }
    return x;
  }
  if (field === "attributes") {
    if (!isNumbers(x) || x.length > 50) throw bad("Those amenities don't look right.");
    // One that's been retired since the form was opened is just left out.
    const nums = [];
    for (const n of new Set(x)) if ((await byNum(ctx, "attributes", n))?.type === (kind === "place" ? "location" : "drink")) nums.push(n);
    return nums;
  }
  if (["type", "latitude", "longitude"].includes(field)) {
    if (x === null) return null;
    if (typeof x !== "number" || !Number.isFinite(x)) throw bad("That number doesn't look right.");
    if ((field === "latitude" || field === "longitude") && Math.abs(x) > (field === "latitude" ? 90 : 180)) throw bad("That number doesn't look right.");
    if (field === "type" && !(await byNum(ctx, kind === "place" ? "locationTypes" : "drinkTypes", x))) throw bad("Unknown type.");
    return x;
  }
  if (x !== null && typeof x !== "string") throw bad("That text doesn't look right.");
  const s = x?.trim() || null;
  if (field === "name" && !s) throw bad("It needs a name.");
  if (s && s.length > 200) throw bad("That text is too long.");
  if (s && field === "website" && !/^https?:\/\//i.test(s)) throw bad("Websites start with https://");
  if (s && field === "instagram" && !/^[\w.]+$/.test(s)) throw bad("That Instagram handle doesn't look right.");
  return s;
}

async function apply(ctx: MutationCtx, kind: Kind, num: number, changes: Doc<"edits">["changes"]) {
  const row = await find(ctx, kind, num);
  if (!row) return;
  const { opening, ...fields } = Object.fromEntries(changes.map((c) => [c.field, c.to]));
  if (kind === "drink") {
    await ctx.db.patch("drinks", row._id as Id<"drinks">, await drinkFields(ctx, fields));
    return;
  }
  const id = row._id as Id<"locations">;
  await ctx.db.patch("locations", id, await locationFields(ctx, fields));
  if (opening === undefined || !isHours(opening)) return;
  for (const old of await ctx.db.query("openingHours").withIndex("by_location", (q) => q.eq("locationId", id)).take(100)) await ctx.db.delete("openingHours", old._id);
  await addHours(ctx, id, opening);
}

const waitingBy = (ctx: QueryCtx, userId: Id<"users">) =>
  ctx.db.query("edits").withIndex("by_user", (q) => q.eq("userId", userId).eq("status", "waiting").eq("added", false)).take(100);

// -------------------------------------------------------------- members

/** Save a form: live at once for an admin or an editor ("applied"), otherwise "waiting" for one; "partly": some of each. "same": nothing was changed. */
export const submit = mutation({
  args: { kind: editKind, num: v.number(), data: v.record(v.string(), editValue) },
  returns: v.union(v.literal("applied"), v.literal("waiting"), v.literal("partly"), v.literal("same")),
  handler: async (ctx, { kind, num, data }) => {
    const me = await requireEditor(ctx);
    const now = await valuesOf(ctx, kind, num);
    const row = await find(ctx, kind, num);
    if (!now || !row) throw new ConvexError({ code: "NOT_FOUND", message: "Not found." });
    let changes: Doc<"edits">["changes"] = [];
    for (const field of Object.keys(now)) {
      if (!(field in data)) continue;
      const to = await clean(ctx, kind, field, data[field]);
      if (!same(now[field], to)) changes.push({ field, from: now[field], to });
    }
    if (me.isAdmin) {
      if (!changes.length) return "same";
      await apply(ctx, kind, num, changes);
      return "applied";
    }
    const live = me.editor === "yes" ? changes.filter((c) => kind === "drink" || !HELD.includes(c.field)) : [];
    if (live.length) {
      await apply(ctx, kind, num, live);
      await ctx.db.insert("edits", { kind, num, added: true, live: true, userId: me._id, status: "waiting", changes: live, at: Date.now() });
      changes = changes.filter((c) => !live.includes(c));
      await tellLive(ctx, me, { kind, num, name: row.name });
    }
    // The form opens with what you suggested before, so what it sends now replaces that.
    const waiting = await waitingBy(ctx, me._id);
    const before = waiting.find((e) => e.kind === kind && e.num === num);
    if (!changes.length) {
      if (before) await ctx.db.delete("edits", before._id);
      return live.length ? "applied" : "same";
    }
    if (before) {
      await ctx.db.patch("edits", before._id, { changes, at: Date.now() });
      return live.length ? "partly" : "waiting";
    }
    if (waiting.length >= MAX_WAITING) throw new ConvexError({ code: "TOO_MANY", message: "Too many suggestions waiting." });
    await ctx.db.insert("edits", { kind, num, added: false, userId: me._id, status: "waiting", changes, at: Date.now() });
    if (!live.length) await notifyAdmins(ctx, { body: `@${me.username} suggested a change to ${row.name}.`, kind: "review", actor: me.username, place: row.name, ...(kind === "place" ? { placeNum: num } : { drinkNum: num }) });
    return live.length ? "partly" : "waiting";
  },
});

/** What you suggested for this place or drink and is still waiting, in the shape its page and form use. */
export const mine = query({
  args: { kind: editKind, num: v.number(), language: v.optional(v.string()) },
  handler: async (ctx, { kind, num, language }) => {
    const me = await getMember(ctx);
    if (!me) return null;
    const e = (await waitingBy(ctx, me._id)).find((x) => x.kind === kind && x.num === num);
    if (!e) return null;
    const out: Record<string, unknown> = {};
    for (const { field, to } of e.changes) {
      if (field === "type") {
        const ty = await byNum(ctx, kind === "place" ? "locationTypes" : "drinkTypes", to as number | null);
        out.type = ty ? { id: ty.num, name: nameIn(ty, language) } : null;
      } else out[field] = to;
    }
    return out;
  },
});

// --------------------------------------------------------------- admins

async function shown(ctx: QueryCtx, kind: Kind, field: string, x: Value, language?: string): Promise<Value> {
  if (typeof x !== "number") return x;
  if (field === "type") return nameIn(await byNum(ctx, kind === "place" ? "locationTypes" : "drinkTypes", x), language) || null;
  return x;
}

const LIST = 100;
const waiting = (ctx: QueryCtx) => ctx.db.query("edits").withIndex("by_status", (q) => q.eq("status", "waiting")).take(LIST);

/** How many are waiting, for Settings. 0 for anyone but an admin. */
export const toReviewCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => ((await getMember(ctx))?.isAdmin ? (await waiting(ctx)).length : 0),
});

/** What's waiting, oldest first, with only what each one changes. `now`: it was changed by someone else since. */
export const toReview = query({
  args: { language: v.optional(v.string()) },
  handler: async (ctx, { language }) => {
    if (!(await getMember(ctx))?.isAdmin) return [];
    const out = [];
    for (const e of await waiting(ctx)) {
      const [row, now, user] = [await find(ctx, e.kind, e.num), await valuesOf(ctx, e.kind, e.num), await ctx.db.get("users", e.userId)];
      const changes = [];
      if (now) for (const c of e.changes) {
        changes.push({
          field: c.field,
          from: await shown(ctx, e.kind, c.field, c.from, language),
          to: await shown(ctx, e.kind, c.field, c.to, language),
          now: same(now[c.field], e.live ? c.to : c.from) ? undefined : { value: await shown(ctx, e.kind, c.field, now[c.field], language) },
        });
      }
      out.push({ id: e._id, at: e.at, kind: e.kind, num: e.num, added: e.added && !e.live, live: !!e.live, name: row?.name ?? null, username: user?.username ?? null, user_id: e.userId, canStop: !!user && !user.isAdmin && !user.noEdits, created_at: iso(e.at), changes });
    }
    return out;
  },
});

async function waitingEdit(ctx: MutationCtx, id: Id<"edits">) {
  const e = await ctx.db.get("edits", id);
  // Another admin got there first, or it was taken back.
  if (!e || e.status !== "waiting") throw new ConvexError({ code: "GONE", message: "Already dealt with." });
  return e;
}

/** `gold`: it turned their bean for this café gold. */
async function tell(ctx: MutationCtx, e: Doc<"edits">, ok: boolean, { reason, gold }: { reason?: string; gold?: boolean } = {}) {
  const row = await find(ctx, e.kind, e.num);
  // It was live already: only news if it turned a bean gold.
  if (!row || (ok && e.added && !gold)) return;
  // Someone who was stopped isn't told of it, so not of a refusal either.
  if (!ok && (await ctx.db.get("users", e.userId))?.noEdits) return;
  const added = e.added && !e.live;
  await notify(ctx, {
    userId: e.userId, kind: ok ? (added ? "cap" : "edit_ok") : "edit_no", place: row.name, reason, ...(gold ? { cap: "gold" as const } : {}),
    body: ok ? (added ? `Your bean for ${row.name} is now gold. Thanks for adding it!` : `Your change to ${row.name} is live. Thanks!`) : `Your change to ${row.name} wasn't kept.${reason ? ` ${reason}` : ""}`,
    ...(e.kind === "place" ? { placeNum: e.num } : { drinkNum: e.num }),
  });
}

const approvedBy = (ctx: QueryCtx, id: Id<"users">) => ctx.db.query("edits").withIndex("by_user", (q) => q.eq("userId", id).eq("status", "approved")).take(2000);

/** The first time they have enough approved changes: the admins are asked if they get the Coilà bean. */
async function askEditor(ctx: MutationCtx, id: Id<"users">) {
  const u = await ctx.db.get("users", id);
  if (!u || u.editor || u.isAdmin || u.noEdits || (await approvedBy(ctx, id)).length < EDITOR_CHANGES) return;
  await ctx.db.patch("users", id, { editor: "asked" });
  await notifyAdmins(ctx, { kind: "editor_ask", actor: u.username, body: `@${u.username} has ${EDITOR_CHANGES} approved changes. Do they get the Coilà bean?` });
}

/** Take an editor's change back, but for what someone has changed again since. */
async function undo(ctx: MutationCtx, e: Doc<"edits">) {
  const now = await valuesOf(ctx, e.kind, e.num);
  if (now) await apply(ctx, e.kind, e.num, e.changes.filter((c) => same(now[c.field], c.to)).map((c) => ({ ...c, to: c.from })));
}

/** Put it live: it turns their bean for that café gold. `at`: the version that was on screen, so nobody can swap it for something else while it's being read. */
export const approve = mutation({
  args: { id: v.id("edits"), at: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, at }) => {
    const me = await requireAdmin(ctx);
    const e = await waitingEdit(ctx, id);
    if (e.at !== at) throw new ConvexError({ code: "CHANGED", message: "Changed while you were reading." });
    if (!e.live) await apply(ctx, e.kind, e.num, e.changes);
    const gold = e.kind === "place" && !(await approvedBy(ctx, e.userId)).some((o) => o.kind === "place" && o.num === e.num);
    await ctx.db.patch("edits", id, { status: "approved", reviewedBy: me._id });
    await tell(ctx, e, true, { gold });
    await askEditor(ctx, e.userId);
    return null;
  },
});

export const refuse = mutation({
  args: { id: v.id("edits"), reason: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { id, reason }) => {
    const me = await requireAdmin(ctx);
    const e = await waitingEdit(ctx, id);
    if (e.added && !e.live) throw bad("Remove it instead.");
    if (e.live) await undo(ctx, e);
    const why = reason?.trim().slice(0, 200) || undefined;
    await ctx.db.patch("edits", id, { status: "refused", reviewedBy: me._id, reason: why });
    await tell(ctx, e, false, { reason: why });
    return null;
  },
});

/** Take out a place or drink a member added. Not once it's in someone's history: that would leave holes in their visits. */
export const removeAdded = mutation({
  args: { id: v.id("edits") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const me = await requireAdmin(ctx);
    const e = await waitingEdit(ctx, id);
    if (!e.added || e.live) throw bad("Only something newly added can be removed.");
    const row = await find(ctx, e.kind, e.num);
    if (row && e.kind === "place") {
      const l = row._id as Id<"locations">;
      const used = (await ctx.db.query("visits").withIndex("by_location_time", (q) => q.eq("locationId", l)).first())
        ?? (await ctx.db.query("crawls").take(500)).find((c) => c.locationIds.includes(l));
      if (used) throw new ConvexError({ code: "IN_USE", message: "Already in use." });
      for (const table of ["openingHours", "favouriteLocations", "dislikedLocations", "beenLocations", "tastes"] as const) {
        for (const r of await ctx.db.query(table).withIndex("by_location", (q: any) => q.eq("locationId", l)).take(1000)) await ctx.db.delete(table, r._id as any);
      }
      await ctx.db.delete("locations", l);
    } else if (row) {
      const d = row._id as Id<"drinks">;
      if (await ctx.db.query("visitDrinks").withIndex("by_drink_time", (q) => q.eq("drinkId", d)).first()) throw new ConvexError({ code: "IN_USE", message: "Already in use." });
      for (const table of ["tastes"] as const) {
        for (const r of await ctx.db.query(table).withIndex("by_drink", (q: any) => q.eq("drinkId", d)).take(1000)) await ctx.db.delete(table, r._id as any);
      }
      await ctx.db.delete("drinks", d);
    }
    // Suggestions about something that's gone go with it. Approved ones stay: they count towards the Coilà bean.
    for (const other of await ctx.db.query("edits").withIndex("by_target", (q) => q.eq("kind", e.kind).eq("num", e.num)).take(200)) {
      if (other._id !== id && other.status !== "approved") await ctx.db.delete("edits", other._id);
    }
    await ctx.db.patch("edits", id, { status: "refused", reviewedBy: me._id });
    return null;
  },
});

/** Stop someone adding and correcting places and drinks, or let them again. They aren't told. Drinks and visits aren't touched. */
export const setStopped = mutation({
  args: { user: v.id("users"), stopped: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { user, stopped }) => {
    await requireAdmin(ctx);
    const u = await ctx.db.get("users", user);
    if (!u) throw new ConvexError({ code: "NOT_FOUND", message: "Not found." });
    if (u.isAdmin && stopped) throw bad("An admin can't be stopped.");
    await ctx.db.patch("users", user, { noEdits: stopped || undefined });
    return null;
  },
});

/** Give someone the Coilà bean, or not (or no longer). They're told when they get it, never when they don't. */
export const setEditor = mutation({
  args: { user: v.id("users"), editor: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { user, editor }) => {
    await requireAdmin(ctx);
    const u = await ctx.db.get("users", user);
    if (!u) throw new ConvexError({ code: "NOT_FOUND", message: "Not found." });
    if (u.isAdmin) throw bad("An admin always has it.");
    if (editor && u.noEdits) throw bad("Their edits are stopped.");
    if ((u.editor === "yes") === editor && u.editor !== "asked") return null;
    await ctx.db.patch("users", user, { editor: editor ? "yes" : "no" });
    if (editor) await notify(ctx, { userId: user, kind: "editor", body: "You've got the Coilà bean! Your corrections now go live straight away." });
    // Taken back before they saw it: nothing to celebrate.
    else for (const n of await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", user)).order("desc").take(200)) if (n.kind === "editor") await ctx.db.delete("notifications", n._id);
    return null;
  },
});

/** Who has enough approved changes and waits for an answer, then who has the Coilà bean. Admins aren't listed: they always have it. */
export const editors = query({
  args: {},
  returns: v.array(v.object({ user_id: v.id("users"), username: v.string(), f_name: v.string(), l_name: v.string(), asked: v.boolean(), approved: v.number() })),
  handler: async (ctx) => {
    if (!(await getMember(ctx))?.isAdmin) return [];
    const out = [];
    for (const state of ["asked", "yes"] as const) {
      for (const u of await ctx.db.query("users").withIndex("by_editor", (q) => q.eq("editor", state)).take(100)) {
        if (!u.isAdmin && !u.noEdits) out.push({ user_id: u._id, username: u.username ?? "", f_name: u.firstName ?? "", l_name: u.lastName ?? "", asked: state === "asked", approved: (await approvedBy(ctx, u._id)).length });
      }
    }
    return out;
  },
});

export const stopped = query({
  args: {},
  returns: v.array(v.object({ user_id: v.id("users"), username: v.string(), f_name: v.string(), l_name: v.string() })),
  handler: async (ctx) => {
    if (!(await getMember(ctx))?.isAdmin) return [];
    const rows = await ctx.db.query("users").withIndex("by_no_edits", (q) => q.eq("noEdits", true)).take(200);
    return rows.map((u) => ({ user_id: u._id, username: u.username ?? "", f_name: u.firstName ?? "", l_name: u.lastName ?? "" }));
  },
});
