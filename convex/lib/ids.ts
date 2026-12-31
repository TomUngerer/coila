/**
 * The app's ids. Places, drinks, crawls and other catalogue rows keep the
 * integer ids the Android app used (`num`), so its screens work unchanged;
 * people, visits and the rows that hang off them use Convex ids.
 */
import { ConvexError } from "convex/values";
import type { Doc, Id, TableNames } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export type NumTable =
  | "avatarTypes"
  | "avatars"
  | "friendGroups"
  | "drinkTypes"
  | "locationTypes"
  | "attributes"
  | "locations"
  | "openingHours"
  | "drinks"
  | "crawls";

export async function nextNum(ctx: MutationCtx, table: NumTable): Promise<number> {
  const row = await ctx.db
    .query("counters")
    .withIndex("by_table", (q) => q.eq("table", table))
    .unique();
  if (row === null) {
    await ctx.db.insert("counters", { table, next: 2 });
    return 1;
  }
  await ctx.db.patch("counters", row._id, { next: row.next + 1 });
  return row.next;
}

export async function byNum<T extends NumTable>(ctx: QueryCtx, table: T, num: number | null | undefined) {
  if (num === null || num === undefined || !Number.isFinite(num)) return null;
  return (await ctx.db
    .query(table)
    .withIndex("by_num" as never, (q: any) => q.eq("num", num))
    .unique()) as Doc<T> | null;
}

export async function mustNum<T extends NumTable>(ctx: QueryCtx, table: T, num: number | null | undefined) {
  const doc = await byNum(ctx, table, num);
  if (doc === null) throw new ConvexError({ code: "NOT_FOUND", message: `Not found (${table} ${num}).` });
  return doc;
}

/** Many rows by num, in the order asked, skipping missing ones. */
export async function manyByNum<T extends NumTable>(ctx: QueryCtx, table: T, nums: readonly number[]) {
  const out: Doc<T>[] = [];
  for (const n of nums) {
    const d = await byNum(ctx, table, n);
    if (d) out.push(d);
  }
  return out;
}

export function nameIn(doc: { name: string; nameFr?: string } | null | undefined, language: string | undefined) {
  if (!doc) return "";
  return language === "fr" && doc.nameFr ? doc.nameFr : doc.name;
}

export const iso = (ms: number) => new Date(ms).toISOString();

export function parseTime(t: string | number | undefined | null): number {
  if (t === undefined || t === null || t === "") return Date.now();
  if (typeof t === "number") return t;
  const ms = Date.parse(t.includes("T") || t.includes("Z") ? t : t.replace(" ", "T"));
  if (Number.isNaN(ms)) throw new ConvexError({ code: "BAD_DATE", message: `Bad date: ${t}` });
  return ms;
}

export type { TableNames };

const looked = new WeakMap<object, Map<string, Promise<unknown>>>();
/**
 * A type, a tag…: read once per call, however many drinks or places share it. Every read counts towards
 * the plan's limit, the same row again too. Not for rows the call itself changes.
 */
export function lookUp<T extends "drinkTypes" | "attributes" | "locationTypes">(ctx: QueryCtx, table: T, id: Id<T>) {
  let rows = looked.get(ctx);
  if (!rows) looked.set(ctx, (rows = new Map()));
  let row = rows.get(id);
  if (!row) rows.set(id, (row = ctx.db.get(table, id as never)));
  return row as Promise<Doc<T> | null>;
}
