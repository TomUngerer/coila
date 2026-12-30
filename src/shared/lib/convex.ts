/**
 * The app's data calls go to Convex. Hooks keep react-query (as in the
 * Android app) and fetch with one-off Convex calls, so the screens' cache
 * keys and invalidations work unchanged.
 */
import { ConvexError } from "convex/values";
import type { FunctionReference } from "convex/server";
import { convex } from "../../lib/convex";
import { callsAllowed } from "./gate";
export { api } from "../../../convex/_generated/api";
export type { Id } from "../../../convex/_generated/dataModel";
export { convex };

function readable(e: unknown): Error {
  if (e instanceof ConvexError) {
    const d = e.data as { message?: string } | string;
    return new Error(typeof d === "string" ? d : (d?.message ?? "Something went wrong."));
  }
  if (e instanceof Error) {
    // Server errors arrive as "[CONVEX Q(...)] ... Uncaught Error: <msg>"
    const match = e.message.match(/Uncaught (?:Convex)?Error: ([^\n]+)/);
    return new Error(match ? match[1] : e.message);
  }
  return new Error(String(e));
}

/** Convex takes plain JSON: dates become ISO strings, undefined keys go. */
export function clean(x: any): any {
	if (x instanceof Date) return x.toISOString()
	if (Array.isArray(x)) return x.map(clean)
	if (x && typeof x === "object") {
		const out: Record<string, unknown> = {}
		for (const [k, v] of Object.entries(x)) if (v !== undefined) out[k] = clean(v)
		return out
	}
	return x
}

export async function q<F extends FunctionReference<"query">>(fn: F, args: F["_args"]): Promise<F["_returnType"]> {
  try {
    await callsAllowed();
    return await convex.query(fn, clean(args));
  } catch (e) {
    throw readable(e);
  }
}
/** Changes on their way: the page head asks before leaving while there are any (src/layouts/AppPage.astro). */
let sending = 0;
if (typeof window !== "undefined") (window as any).__coilaPending = () => sending > 0;
async function track<T>(send: () => Promise<T>): Promise<T> {
  await callsAllowed();
  sending++;
  try { return await send(); } finally { sending--; }
}

export async function m<F extends FunctionReference<"mutation">>(fn: F, args: F["_args"]): Promise<F["_returnType"]> {
  try {
    return await track(() => convex.mutation(fn, clean(args)));
  } catch (e) {
    throw readable(e);
  }
}
/**
 * A change that must happen now or not at all (checking in): with no signal it fails within seconds, and is never
 * sent later. Use it in a mutation with `networkMode: "always"`, or react-query waits for the signal by itself.
 */
export async function mNow<F extends FunctionReference<"mutation">>(fn: F, args: F["_args"]): Promise<F["_returnType"]> {
  const until = Date.now() + 6000;
  while (!convex.connectionState().isWebSocketConnected || navigator.onLine === false) {
    if (navigator.onLine === false || Date.now() > until) throw new Error("No connection");
    await new Promise((done) => setTimeout(done, 150));
  }
  return m(fn, args);
}
export async function a<F extends FunctionReference<"action">>(fn: F, args: F["_args"]): Promise<F["_returnType"]> {
  try {
    return await track(() => convex.action(fn, clean(args)));
  } catch (e) {
    throw readable(e);
  }
}
