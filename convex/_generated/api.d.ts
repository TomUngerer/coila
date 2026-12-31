/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as auth from "../auth.js";
import type * as caps from "../caps.js";
import type * as catalog from "../catalog.js";
import type * as cheers from "../cheers.js";
import type * as crawls from "../crawls.js";
import type * as devEmail from "../devEmail.js";
import type * as edits from "../edits.js";
import type * as emailCodes from "../emailCodes.js";
import type * as lib_at from "../lib/at.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_buddies from "../lib/buddies.js";
import type * as lib_caps from "../lib/caps.js";
import type * as lib_emails from "../lib/emails.js";
import type * as lib_ids from "../lib/ids.js";
import type * as lib_notify from "../lib/notify.js";
import type * as lib_opens from "../lib/opens.js";
import type * as likes from "../likes.js";
import type * as outings from "../outings.js";
import type * as people from "../people.js";
import type * as places from "../places.js";
import type * as push from "../push.js";
import type * as pushSend from "../pushSend.js";
import type * as recap from "../recap.js";
import type * as seed from "../seed.js";
import type * as tastes from "../tastes.js";
import type * as users from "../users.js";
import type * as visits from "../visits.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  auth: typeof auth;
  caps: typeof caps;
  catalog: typeof catalog;
  cheers: typeof cheers;
  crawls: typeof crawls;
  devEmail: typeof devEmail;
  edits: typeof edits;
  emailCodes: typeof emailCodes;
  "lib/at": typeof lib_at;
  "lib/auth": typeof lib_auth;
  "lib/buddies": typeof lib_buddies;
  "lib/caps": typeof lib_caps;
  "lib/emails": typeof lib_emails;
  "lib/ids": typeof lib_ids;
  "lib/notify": typeof lib_notify;
  "lib/opens": typeof lib_opens;
  likes: typeof likes;
  outings: typeof outings;
  people: typeof people;
  places: typeof places;
  push: typeof push;
  pushSend: typeof pushSend;
  recap: typeof recap;
  seed: typeof seed;
  tastes: typeof tastes;
  users: typeof users;
  visits: typeof visits;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authEmail: import("@convex-dev/auth/components/email/_generated/component.js").ComponentApi<"authEmail">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
