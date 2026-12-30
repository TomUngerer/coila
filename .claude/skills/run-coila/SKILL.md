---
name: run-coila
description: Build, run, start, screenshot and drive the Coilà web app (Astro + React + Convex). Use when asked to run Coilà, start its dev server, sign up / sign in a test user, take a screenshot of a screen, click through the UI, check a change in the real app, call a Convex function, or run its checks/build.
---

Coilà is one React app, drawn in the browser inside Astro pages, backed by Convex. `.env.local`
points at the project's dev deployment in the cloud (`tomungerer:coila:dev/tom`, Ireland): it always answers, and `npx convex dev`
is only needed to push changes to `convex/`. You drive it with `.claude/skills/run-coila/driver.mjs`: headless Chrome
(playwright-core using the installed Google Chrome), one command per line on stdin.
Its profile persists, so a sign-in carries over to the next run.

All paths below are relative to the project root (`coila/`). Verified on macOS with Node 22.23.4.

## Prerequisites

- Node ≥ 22.23.4 (`engines` in package.json) and Google Chrome installed (the driver
  launches it via `channel: "chrome"`; no Playwright browser download is needed).
- `npm install` in the project, then once for the driver:

```bash
npm install --prefix .claude/skills/run-coila
```

## Start the backend and the app

Check what is already up first. Another session often has both running, and you
should leave those alone:

```bash
npx astro dev status            # the app, on 4342
pgrep -fl "convex dev"          # the watcher that pushes convex/ to the dev deployment
```

If they are missing:

```bash
npx convex dev                                  # only when changing convex/. Long-running: start it in the background (run_in_background)
npx astro dev --background --port 4342          # returns at once; says "already running" if it is
```

- **Use port 4342, not the config's 4340.** The backend's `SITE_URL` is `http://localhost:4342`
  (`npx convex env get SITE_URL`), and every verify, magic-link and reset email links there.
- `npx astro dev logs` shows server errors **and the browser's console errors** (it relays them).
- `npx astro dev stop` stops a background server. Only stop one you started.

## Run (agent path): the driver

```bash
export COILA_OUT=/tmp/coila        # screenshots -> $COILA_OUT/shots, Chrome profile -> $COILA_OUT/profile
U=drv$(date +%s)
node .claude/skills/run-coila/driver.mjs <<EOF
signup $U@coila.test Passw0rd!23 $U
verify
ss today
click Explore
ss explore
viewport 1280 800
goto /
ss desktop
errors
EOF
```

This ran end to end. `signup` returns `Check your email`, and `verify` opens the newest link in the
dev inbox and lands signed in on the welcome screens (`/welcome`), which a new account sees once: `click Next`
through them, or `goto /` after they finish. Then **open the PNGs with Read
and look at them.** Each command echoes `> cmd` and then its result (a URL, a file path, `ok`
or `ERROR …`). The exit code is 1 if any command failed. A run takes about 5 s plus whatever you wait for.

Later runs reuse the session. To sign in again, use the account you made with `signup` + `verify`:

```bash
node .claude/skills/run-coila/driver.mjs <<EOF
signout
signin $U@coila.test Passw0rd!23
click Calendar
ss calendar
EOF
```

The driver uses English; `COILA_LANG=fr` gives the French a new visitor sees. When you're done, delete the account:
`npx convex run seed:removeTestUsers '{"only":"<username>"}'`.

| command | what it does |
|---|---|
| `goto <path>` | open `COILA_URL`+path (default `http://localhost:4342`), wait for the app to render |
| `ss [name]` / `ssfull [name]` | viewport / full-page screenshot → `$COILA_OUT/shots/<name>.png` |
| `viewport <w> <h>` | default 390×844 (phone, bottom tab bar). From 700px wide it shows a rail, from 1100px a labelled sidebar |
| `click <text or css>` | visible button / link / tab with that exact text, else a CSS selector |
| `fill <label> = <value>` | fill the field by its label text (goes through React's onChange) |
| `press <key>`, `wait <text>`, `sleep <ms>` | keyboard, wait for visible text (15 s), pause |
| `text`, `url`, `eval <js>` | print the main column's text, the URL, or a JS result |
| `signup <email> <pw> <username>` | fill and submit the sign-up form (name "Test Driver", born 1990-01-01) |
| `verify` | `npx convex run devEmail:latest`, then open its first link |
| `signin <email> <pw>` / `signout` | password sign-in / clear localStorage (signed out) |
| `errors` | browser console errors and page errors seen during this run |
| `check` | fail if the screen is blank, the error boundary or a not-found page; else print `<path> :: <heading>` |
| `expect <text>` | fail unless the text is visible (10 s). Input values don't count: read them with `eval` |
| `noerrors` | fail if any browser error was seen (React's `%o` format strings are expanded) |
| `help`, `quit` | |

Interactive: run `node .claude/skills/run-coila/driver.mjs` in tmux and send one command at a time
(it prints a `coila> ` prompt on a TTY). `HEADED=1` shows the window.

## Direct invocation (backend only)

Convex functions run against the local backend without the UI (never add `--prod`):

```bash
npx convex run people:usernameTaken '{"username":"coilatom"}'   # -> true
npx convex run devEmail:latest      # newest caught auth email: { to, subject, links }
npx convex run seed:all             # fills an empty deployment; "Already seeded." otherwise
npx convex env list                 # names only (values are hidden from agents)
```

## Checks and build

```bash
npm run check:i18n   # "every t() text has a French entry."
npm run check        # astro check + tsc on convex/ + eslint: 0 errors, 0 warnings (hints are fine)
npm run build        # runs check:i18n, then astro build -> dist/ (~2 s)
npm run smoke        # the driver through 55 screens: "smoke: ok, 55 screens rendered, no browser errors" (run it in the background; `SMOKE=log` and `SMOKE=screens` are its two halves, to run side by side)
```

There is no unit test suite. `npm run smoke` (`scripts/smoke.mjs`) is the regression check: it needs the
backend and the dev server on 4342 running. It signs up a fresh `smoke<timestamp>` user through the dev
inbox in a fresh profile, then visits the signed-out screens, the tabs, a drink and its edit form, every
other signed-in screen and the desktop layout, and signs out. It fails on any driver `ERROR` or browser
error and lists the failing steps. Don't edit `src/` or `convex/` while it runs: the dev server reloads under it.
If you stop it, its user stays: remove it with `seed:removeTestUsers`. `VERBOSE=1` prints the driver's full log, and screenshots land in
`$TMPDIR/coila-smoke-<timestamp>/shots`. When you add a screen, add it to `steps` in `scripts/smoke.mjs`.

## Run (human path)

`npx convex dev`, then `npx astro dev --port 4342`, then open http://localhost:4342. Ctrl-C each to stop.

## Gotchas

- **`#root` is never empty.** It always holds Astro's `<astro-island>`, so "root has children"
  is true before React mounts, and the first screenshot is just the grey placeholder. The
  driver waits for content *inside* the island, with no `.splash`, `.skel` or `.spinner` (a button's
  `.spinner--sm` is allowed). Write your own waits the same way.
- **Sign-up needs a confirmed email.** Sign-up only sends a link. `DEV_EMAIL_INBOX=1` is
  set on the dev backend, so the email goes into the `devEmails` table instead of Resend.
  `verify` reads it from there. Never set this on a real deployment.
- **The "Already have an account?" link** matches a naive `text=/already/` wait. That is why `signup`
  waits for the "Check your email" card or `.notice--error`.
- **Several sign-ups within a few minutes are slowed down** by the backend's limit, so `signup` can take up to a minute.
  Reuse one account rather than making many.
- **Signed-in users get redirected away from `/sign-up` and `/sign-in`.** Run `signout` before
  `signup` or `signin`, or `fill` times out.
- **`signout` on a fresh run** used to fail with `SecurityError … localStorage … Access is denied`,
  because the page starts on `about:blank`. The driver now opens the app first.
- **Full-page screenshots** draw the fixed bottom tab bar in the middle of long lists.
  `ss` captures the viewport for that reason. Use `ssfull` only when you need the whole page.
- **Don't start a second `astro dev` for a test port.** A project gets one background dev server:
  `npx astro dev --port 4350` detached and *replaced* the shared one on 4342, and stopping it
  left none. If you must, restart the shared one afterwards with
  `npx astro dev --background --port 4342 --host` and say so.
- **After renaming or moving a module, the running dev server serves stale imports.** It kept
  serving `App.tsx` with `import … "/src/web/router.tsx"` after that file became `router.ts`, and
  the page went blank (`Failed to fetch dynamically imported module … App.tsx`, 404s in `errors`).
  Restart the dev server, or `touch` the importers so Vite re-transforms them.
- **Testing live reload:** a `window.__x` marker that survives an edit means no full reload, but
  not that module state survived. Count module runs instead (a temporary
  `globalThis.__runs` counter in the module), and navigate after the edit. Edit probes go
  at the end of a file and must be removed afterwards (`grep -rl "hmr probe" src`).
- **Maps come from OpenStreetMap and one font from Adobe**, so screenshots need network access, but no API key.

## Troubleshooting

- **`ERROR locator.fill: Timeout 10000ms exceeded`** on `signup`/`signin`: you are already signed in
  and were redirected. Run `signout` first, or use `url` to see where you are.
- **`signup` prints `That username is taken. Try another one.`**: use a fresh `$U`.
- **The verify link opens a port nobody serves**: the dev server isn't on 4342 (see `SITE_URL` above).
