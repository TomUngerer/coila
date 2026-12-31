#!/usr/bin/env node
/**
 * Coilà browser driver: headless Chrome (playwright-core, channel "chrome")
 * reading one command per line from stdin. The profile persists between runs,
 * so a sign-in survives (Convex Auth keeps its tokens in localStorage).
 *
 *   node .claude/skills/run-coila/driver.mjs <<'EOF'
 *   goto /sign-in
 *   ss sign-in
 *   EOF
 *
 * Env: COILA_URL (default http://localhost:4342), COILA_OUT (screenshots +
 * profile, default $TMPDIR/coila-driver), HEADED=1 to watch it.
 * Run `help` for the command list.
 */
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const BASE = (process.env.COILA_URL || "http://localhost:4342").replace(/\/$/, "");
const OUT = process.env.COILA_OUT || join(tmpdir(), "coila-driver");
const UNIT = join(dirname(fileURLToPath(import.meta.url)), "../../.."); // the project root
mkdirSync(join(OUT, "shots"), { recursive: true });

const HELP = `commands (one per line; # starts a comment):
  goto <path>              open BASE+path (or a full URL), wait for the app to render
  ss [name]                viewport screenshot -> $OUT/shots/<name>.png
  ssfull [name]            full-page screenshot (fixed tab bar lands mid-page)
  viewport <w> <h>         resize (default 390x844, a phone; 1280 800 for the sidebar layout)
  click <text|css>         click a button/link by its visible text, else a CSS selector
  fill <label> = <value>   fill the field whose <label> text matches (React-safe)
  press <key>              keyboard key, e.g. Enter
  wait <text>              wait until the text is visible (15 s)
  text                     print the page's visible text (main column)
  url                      print the current URL
  eval <js>                evaluate in the page and print the result
  signup <email> <password> <username>   fill + submit the sign-up form
  verify                   open the newest link in the dev inbox (npx convex run devEmail:latest)
  signin <email> <password>              sign in with a password
  signout                  clear the profile's storage (signed out)
  errors                   print console errors / page errors seen so far
  check                    fail if the screen is blank, the error boundary or a not-found page;
                           else print "<path> :: <heading>"
  expect <text>            fail unless the text is visible (10 s)
  noerrors                 fail if any console / page errors were seen, listing them
  sleep <ms>
  quit`;

const ctx = await chromium.launchPersistentContext(join(OUT, "profile"), {
  channel: "chrome",
  headless: !process.env.HEADED,
  viewport: { width: 390, height: 844 },
  locale: "en-GB",
  // SCHEME=dark renders with prefers-color-scheme: dark (the app follows the system theme).
  colorScheme: process.env.SCHEME === "dark" ? "dark" : "light",
});
// The app opens in French; these commands look for the English labels. COILA_LANG=fr leaves it as a new visitor gets it.
if (process.env.COILA_LANG !== "fr") await ctx.addInitScript(() => { try { localStorage.getItem("coila-lang") ?? localStorage.setItem("coila-lang", "en"); } catch { /* about:blank */ } });
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.setDefaultTimeout(10000);
let signedUp = null; // whose email `verify` opens
const errors = [];
page.on("console", async (m) => {
  if (m.type() !== "error") return;
  let text = m.text();
  // React logs errors as format strings ("%o\n\n%s"): print the arguments instead.
  if (/%[osdifcO]/.test(text)) {
    const args = await Promise.all(m.args().map((a) => a.evaluate((v) => (v instanceof Error ? `${v.name}: ${v.message}` : String(v))).catch(() => "")));
    const shown = args.filter((a) => a && !/^%[osdifcO]/.test(a) && a.trim()).join(" ").trim();
    if (shown) text = shown;
  }
  // Which file or service failed: the message alone doesn't say.
  if (text.startsWith("Failed to load resource")) text += ` ${m.location().url}`;
  errors.push(text.split("\n")[0]);
});
page.on("pageerror", (e) => errors.push(String(e)));

const url = (p) => (/^https?:/.test(p) ? p : BASE + (p.startsWith("/") ? p : "/" + p));
/**
 * The app is client-only. #root always holds Astro's <astro-island> wrapper, so
 * wait for React content inside it, with no splash or page spinner (a button's
 * .spinner--sm is fine), and then a short settle for route chunks / queries.
 */
const ready = () => {
  const island = document.querySelector("#root astro-island");
  return !!island?.children.length && !document.querySelector(".splash, .spinner:not(.spinner--sm), astro-island .skel");
};
async function rendered() {
  for (let i = 0; i < 2; i++) {
    await page.waitForFunction(ready, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
}
async function target(s) {
  for (const l of [page.getByRole("button", { name: s, exact: true }), page.getByRole("link", { name: s, exact: true }), page.getByRole("tab", { name: s, exact: true }), page.getByText(s, { exact: true })]) {
    const n = await l.count();
    for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i);
  }
  return page.locator(s).first();
}
const field = (label) => page.getByLabel(label, { exact: false }).first();

async function run(line) {
  const [cmd, ...rest] = line.split(/\s+/);
  const arg = rest.join(" ");
  switch (cmd) {
    case "help": return HELP;
    case "goto": await page.goto(url(arg || "/")); await rendered(); return page.url();
    case "ss": case "ssfull": {
      // Viewport only by default: a full-page shot paints the fixed tab bar mid-page.
      const f = join(OUT, "shots", (arg || `shot-${Date.now()}`) + ".png");
      await page.screenshot({ path: f, fullPage: cmd === "ssfull" });
      return f;
    }
    case "viewport": await page.setViewportSize({ width: +rest[0], height: +rest[1] }); return "ok";
    case "click": await (await target(arg)).click(); await page.waitForTimeout(300); await rendered(); return page.url();
    case "fill": {
      const [label, ...v] = arg.split(" = ");
      await field(label.trim()).fill(v.join(" = "));
      return "ok";
    }
    case "press": await page.keyboard.press(arg); return "ok";
    case "wait": await page.getByText(arg).first().waitFor({ state: "visible", timeout: 15000 }); return "ok";
    case "text": return (await page.locator("main").first().innerText().catch(() => page.locator("body").innerText())).trim();
    case "url": return page.url();
    case "eval": return JSON.stringify(await page.evaluate(arg), null, 1);
    case "sleep": await page.waitForTimeout(+arg); return "ok";
    case "signup": {
      const [email, password, username] = rest;
      signedUp = email;
      await page.goto(url("/sign-up")); await rendered();
      await field("First name").fill("Test");
      await field("Last name").fill("Driver");
      await field("Username").fill(username);
      await field("birth").pressSequentially("01011990"); // the slashes come by themselves
      await page.locator("form button[type=submit]").click();
      await field("Email").waitFor({ timeout: 15000 });
      await field("Email").fill(email);
      await page.locator("input[autocomplete=new-password]").fill(password);
      await page.locator("form button[type=submit]").click();
      // Done = the "Type your code" card, or the form's error notice.
      const done = page.getByText("Type your code").or(page.locator(".notice--error"));
      await done.first().waitFor({ timeout: 20000 });
      // Several test accounts in a few minutes hit the sign-up limit: wait as long as it says, then send it again.
      for (let i = 0; i < 3; i++) {
        const [, n, unit] = (await done.first().innerText()).match(/Try again in (\d+) (second|minute)/) ?? [];
        if (!n) break;
        await page.waitForTimeout((+n + 2) * (unit === "minute" ? 60_000 : 1000));
        await page.locator("form button[type=submit]").click();
        await page.waitForTimeout(1500);
        await done.first().waitFor({ timeout: 20000 });
      }
      return (await done.first().innerText()).trim();
    }
    case "verify": {
      const out = execFileSync("npx", ["convex", "run", "devEmail:latest", JSON.stringify(signedUp ? { to: signedUp } : {})], { cwd: UNIT, encoding: "utf8" });
      const sent = new URL(JSON.parse(out.slice(out.indexOf("{"))).links[0]);
      const link = url(sent.pathname + sent.search + sent.hash); // the copy being tested, whatever SITE_URL says
      await page.goto(link); await rendered(); await page.waitForTimeout(1500);
      return `${link} -> ${page.url()}`;
    }
    case "signin": {
      const [email, password] = rest;
      await page.goto(url("/sign-in")); await rendered();
      await page.locator("input[type=email]").fill(email);
      await page.locator("input[autocomplete=current-password]").fill(password);
      await page.locator("form button[type=submit]").click();
      await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"), { timeout: 15000 }).catch(() => {});
      await rendered();
      return page.url();
    }
    case "signout":
      if (!page.url().startsWith(BASE)) await page.goto(BASE + "/"); // about:blank has no localStorage
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.reload(); await rendered(); return page.url();
    case "errors": return errors.length ? errors.join("\n") : "(no errors)";
    case "check": {
      const s = await page.evaluate(() => {
        const island = document.querySelector("#root astro-island");
        const text = (island?.innerText ?? "").trim();
        const h = document.querySelector(".topbar-title, main h1, h1, h2")?.textContent?.trim();
        return { path: location.pathname, text, heading: h || text.split("\n")[0] || "" };
      });
      const bad = [["Something went wrong", "error boundary"], ["This page doesn't exist", "not-found page"], ["Not found", "router fallback"]]
        .find(([needle]) => s.text.includes(needle));
      if (!s.text) throw new Error(`${s.path}: blank screen`);
      if (bad) throw new Error(`${s.path}: ${bad[1]} (${s.text.split("\n").slice(0, 2).join(" / ")})`);
      return `${s.path} :: ${s.heading}`;
    }
    case "expect": await page.getByText(arg).first().waitFor({ state: "visible" }); return "ok";
    case "noerrors": if (errors.length) throw new Error(`${errors.length} browser error(s): ${errors.join(" | ")}`); return "ok";
    case "quit": case "exit": return null;
    default: return `unknown command: ${cmd} (try help)`;
  }
}

const rl = createInterface({ input: process.stdin, terminal: false });
const tty = process.stdin.isTTY;
if (tty) process.stdout.write("coila> ");
let code = 0;
for await (const raw of rl) {
  const line = raw.trim();
  if (!line || line.startsWith("#")) { if (tty) process.stdout.write("coila> "); continue; }
  try {
    const r = await run(line);
    if (r === null) break;
    console.log(`> ${line}\n${r}`);
  } catch (e) {
    code = 1;
    console.log(`> ${line}\nERROR ${String(e.message || e).split("\n")[0]}`);
  }
  if (tty) process.stdout.write("coila> ");
}
await ctx.close();
process.exit(code);
