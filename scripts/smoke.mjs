#!/usr/bin/env node
/**
 * Smoke test: drives the running app in headless Chrome through the run-coila
 * driver (.claude/skills/run-coila/driver.mjs) and fails if any screen is
 * blank, shows the error boundary or a not-found page, or logs a browser error.
 *
 *   npm run smoke                       # against http://localhost:4342
 *   COILA_URL=http://localhost:4342 npm run smoke
 *
 * Needs the dev Convex backend and the dev server running, DEV_EMAIL_INBOX=1
 * on the backend (sign-up is confirmed through the dev inbox), and the driver's
 * dependency: npm install --prefix .claude/skills/run-coila
 *
 * Each run signs up a new user (smoke<timestamp>@coila.test) in the dev
 * database, in a fresh browser profile, so runs don't depend on each other.
 * Screenshots: $TMPDIR/coila-smoke-<timestamp>/shots.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DRIVER = join(ROOT, ".claude/skills/run-coila/driver.mjs");
const BASE = (process.env.COILA_URL || "http://localhost:4342").replace(/\/$/, "");
const STAMP = `${Date.now()}${{ log: 1, screens: 2 }[process.env.SMOKE] ?? 0}`; // the last figure keeps two halves started together apart
const OUT = join(tmpdir(), `coila-smoke-${STAMP}`);
const USER = `smoke${STAMP}`;
// A real bar from the Marseille import (seed:marseille), where the smoke user checks in.
const BAR = "Bonino café";
/** Its number in convex/seed.ts, on a backend filled by seed:all. */
const FLAT_WHITE = 10;
const PASSWORD = "Smoke-Test-1";

function fail(msg) {
  console.error(`smoke: ${msg}`);
  process.exit(2);
}

// ------------------------------------------------------------- preflight
if (!existsSync(join(ROOT, ".claude/skills/run-coila/node_modules/playwright-core"))) fail("driver not installed: npm install --prefix .claude/skills/run-coila");
try {
  const r = await fetch(BASE + "/");
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
} catch (e) {
  fail(`the app isn't answering at ${BASE} (${e.message}). Start it: npx astro dev --background --port 4342`);
}
let inbox = "";
try {
  inbox = execFileSync("npx", ["convex", "env", "get", "DEV_EMAIL_INBOX"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
} catch (e) {
  fail(`can't reach the Convex backend (${String(e.stderr || e.message).trim().split("\n")[0]}). Start it: npx convex dev`);
}
if (inbox !== "1") fail("DEV_EMAIL_INBOX isn't 1 on this backend, so sign-up can't be confirmed (dev backend only: npx convex env set DEV_EMAIL_INBOX 1)");

// ---------------------------------------------------------------- script
/** A screen: open it, make sure it rendered, screenshot it. */
const screen = (path, name, ...expects) => [`goto ${path}`, "check", ...expects.map((x) => `expect ${x}`), `ss ${name}`];
/** Fails the run (driver prints ERROR) when the JS throws. */
const assert = (js, message) => `eval (() => { if (!(${js})) throw new Error(${JSON.stringify(message)}); return "ok"; })()`;

/** `SMOKE=log` or `SMOKE=screens`: one half only, so both can run at the same time (each has its own user). */
const HALF = process.env.SMOKE;
const inLog = (list) => (HALF === "screens" ? [] : list);
const inScreens = (list) => (HALF === "log" ? [] : list);

const steps = [
  ...inScreens([
  "# signed out",
  ...screen("/sign-in", "sign-in", "Sign in"),
  ...screen("/sign-up", "sign-up", "Next"),
  ...screen("/forgot-password", "forgot-password"),
  ]),

  "# sign up, confirm through the dev inbox, land signed in",
  `signup ${USER}@coila.test ${PASSWORD} ${USER}`,
  "verify",

  ...inLog([
  "# a new account starts with the welcome screens, once",
  ...screen("/", "welcome", "Check in and log your coffees"),
  assert(`location.pathname === "/welcome"`, "A new account didn't start with the welcome screens"),
  "click Next",
  "expect Sitting in or to go?",
  "ss welcome-to-go",
  "click Next",
  "expect Your coffees, day by day",
  "click Next",
  "expect Find your friends",
  "click Next",
  "click Let's go",
  "sleep 800",
  assert(`location.pathname === "/"`, "The welcome screens didn't end on Today"),
  ...screen("/", "today", "Ready to start?"),
  "# an empty calendar says how it works",
  ...screen("/calendar", "calendar-new", "Your coffees, day by day"),
  "goto /",

  "# log a drink: check in at a place (searched, not the nearby ones, which",
  "# depends on location), skip company, pick a coffee, which logs it. Clicks stay in the",
  "# app: a goto to a page outside the flow would drop what was picked.",
  "click .today-checkin",
  "check",
  // Hidden from others before the bar is picked: picking it checks in at once, and Today says it's private.
  "click .step .check",
  "fill Search locations = Bonino",
  assert(`document.querySelector(".step .check input").checked`, "Searching unticked \"Hide this visit\""),
  `click ${BAR}`,
  // A new account knows nobody yet: no step asking who's there.
  assert(`location.pathname === "/check-in/drink"`, "With no friends yet, checking in didn't go straight to the coffee"),
  "click Flat white",
  "sleep 800",
  assert(`location.pathname === "/"`, "Logging the drink didn't return to Today"),
  `expect ${BAR}`,
  "expect Private visit",
  "expect 1 coffee",
  "ss logged-today",
  "click .same-again",
  "expect 2 coffees",
  // Twice the same sitting in: it's the usual now, one tap away. The other box says to go.
  "click .today-log",
  "check",
  "expect your usual",
  "expect Something else?",
  "ss usuals",
  "goto /",
  "click Calendar",
  "check",
  `expect ${BAR}`,
  "expect 2",
  "ss logged-calendar",
  "expect How was it?",
  "# a visit's form opened with nothing picked beforehand keeps its coffees",
  "click .visit-edit",
  "sleep 600",
  "eval (() => { sessionStorage.clear(); location.reload(); return 1; })()",
  "sleep 2500",
  `expect ${BAR}`,
  "expect Flat white",
  "# the month, from the Calendar",
  "goto /calendar",
  "click .cal-month h1 button",
  "expect 1 new café",
  "ss recap",

  "# the tabs",
  ...screen("/explore?tab=drinks", "explore-drinks", "very short"),
  "click Places",
  "check",
  "sleep 1500",
  assert(`!!document.querySelector(".explore-map")`, "The places didn't open as a map"),
  "ss explore-map",
  "click button.map-chip--switch",
  "sleep 800",
  assert(`!document.querySelector(".explore-map")`, "The map didn't switch to the list"),
  "ss explore-locations",
  "click Friends",
  "check",
  "ss explore-users",
  // Nobody browses the members: only your friends are listed, anyone else comes up by name.
  assert(`!document.querySelector(".explore .item-main")`, "Explore lists people a new account doesn't know"),
  "fill Search people = er",
  "sleep 600",
  "click .explore .item-main",
  assert(`location.pathname.startsWith("/@")`, "A person didn't open at /@username"),
  "check",
  "sleep 1200",
  "ss person",
  ...screen("/calendar", "calendar", "Add a visit"),
  ...screen("/me", "me", `@${USER}`),
  "# no coffee beans yet: how to earn them",
  "click .cap-pile",
  "expect One for each café you go to.",
  "ss caps",

  "# a drink, and its edit form (opens prefilled)",
  ...screen("/explore?tab=drinks", "explore-again"),
  "click Flat white",
  "check",
  "expect With milk",
  "expect Having one now?",
  "expect milk foam",
  // Liked at that café, not everywhere.
  "expect Is it your usual?",
  "click .taste [data-tone=red]",
  "sleep 800",
  assert(`document.querySelector(".taste [data-tone=red]")?.getAttribute("aria-pressed") === "true"`, "Liking a coffee at a café didn't stay"),
  "ss drink",
  `goto /drinks/${FLAT_WHITE}/edit`,
  "check",
  "sleep 1000",
  assert(`document.querySelector("input")?.value === "Flat white"`, "Edit drink didn't prefill the name"),

  ...screen("/stats/drinks", "stats-drinks", "Flat white"),
  ...screen("/stats/places", "stats-places", BAR),
  ...screen("/stats/favourite-drinks", "stats-liked-at", "Flat white", BAR),
  ]),

  ...inScreens([
  "# everything else a signed-in user can open",
  ...screen("/drinks/new", "drink-new", "Select type"),
  ...screen("/places/new", "place-new"),
  // Empty, or with what the log half just added this month: only the month's arrows are always there.
  ...screen("/recap", "recap-new"),
  assert(`document.querySelector(".recap-nav")`, "The month recap didn't open"),
  ...screen("/settings/notifications", "settings-notifications", "Friends having a coffee near me"),
  ...screen("/stats/favourite-drinks", "stats-fav-drinks"),
  ...screen("/stats/favourite-places", "stats-fav-places"),
  ...screen("/stats/disliked-drinks", "stats-disliked-drinks"),
  ...screen("/stats/disliked-places", "stats-disliked-places"),
  ...screen("/settings", "settings"),
  ...screen("/settings/profile", "settings-profile"),
  ...screen("/settings/account", "settings-account"),
  ...screen("/settings/preferences", "settings-preferences", "Theme"),
  ...screen("/settings/privacy-policy", "privacy"),
  ...screen("/settings/terms-and-conditions", "terms"),
  ...screen("/settings/review", "settings-review", "Only admins can see this."),
  ...screen("/settings/stopped", "settings-stopped", "Only admins can see this."),
  ...screen("/settings/password", "settings-password"),
  ...screen("/notifications", "notifications"),
  ...screen("/invite", "invite"),
  ...screen("/groups", "groups"),
  ...screen("/groups/new", "group-new"),
  ...screen("/check-in/place", "check-in-place"),
  ...screen("/check-in/drink", "check-in-drink"),
  ...screen("/invite-out", "invite-out"),
  ...screen("/visits/new", "visit-new"),
  ...screen("/me/relationships", "relationships"),
  ...screen("/me/beans", "beans"),
  ...screen("/places/new-type", "place-type-new"),
  ...screen("/places/edit-hours", "place-hours"),
  ...screen("/search/people", "search-people"),
  ...screen("/search/drink-types", "search-drink-types"),

  "# desktop layout (labelled sidebar from 1100px)",
  "viewport 1280 800",
  ...screen("/", "desktop-today"),
  ...screen("/explore", "desktop-explore"),
  ...screen("/calendar", "desktop-calendar"),
  ...screen("/me", "desktop-me"),
  "viewport 390 844",
  ]),

  "# sign out",
  "signout",
  "check",
  "expect Sign in",

  "noerrors",
];

// ------------------------------------------------------------------- run
console.log(`smoke: ${BASE}, user ${USER}, screenshots in ${join(OUT, "shots")}`);
const driver = spawn(process.execPath, [DRIVER], { cwd: ROOT, env: { ...process.env, COILA_URL: BASE, COILA_OUT: OUT }, stdio: ["pipe", "pipe", "inherit"] });
driver.stdin.end(steps.join("\n") + "\n");

let out = "";
driver.stdout.setEncoding("utf8");
driver.stdout.on("data", (chunk) => {
  out += chunk;
  if (process.env.VERBOSE) process.stdout.write(chunk);
});
const code = await new Promise((resolve) => driver.on("close", resolve));

// The driver echoes "> cmd" then the result; a failed command's result starts with ERROR.
const lines = out.split("\n");
const failures = [];
let screens = 0;
for (let i = 0; i < lines.length; i++) {
  if (lines[i] === "> check" && lines[i + 1] && !lines[i + 1].startsWith("ERROR")) screens++;
  if (lines[i].startsWith("ERROR")) {
    const step = (lines[i - 1] ?? "").replace(/^> /, "");
    failures.push(`${step.length > 60 ? step.slice(0, 57) + "..." : step}: ${lines[i].slice(6)}`);
  }
}
// Delete the throwaway account (and what it logged) so runs don't pile up in "Suggested users".
// Kept when KEEP=1, to look around as it afterwards.
if (!process.env.KEEP) {
  try {
    execFileSync("npx", ["convex", "run", "seed:removeTestUsers", JSON.stringify({ only: USER })], { cwd: ROOT, stdio: "ignore" });
  } catch {
    console.error(`smoke: couldn't delete the test account ${USER} (npx convex run seed:removeTestUsers)`);
  }
}
if (failures.length || code !== 0) {
  console.error(`\nsmoke: FAILED (${failures.length} of ${steps.filter((s) => !s.startsWith("#")).length} steps)`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  if (!failures.length) console.error(`  driver exited with code ${code}`);
  console.error(`\nFull log: VERBOSE=1 npm run smoke. Screenshots: ${join(OUT, "shots")}`);
  process.exit(1);
}
console.log(`smoke: ok, ${screens} screens rendered, no browser errors`);
