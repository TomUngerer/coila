# Coilà

Boilà's sister: log your coffees and see where your friends are, in the cafés of Marseille. Copied from Boilà on 30 December
2026, without strengths, sizes, happy hours or the next day's mood. It has its own database, accounts and address.

The code still says `drinks` (coffees), `caps` (coffee beans) and `glass` (the cup) in places, so that a fix made in Boilà can be
brought over: `git fetch boila && git cherry-pick <commit>`. Never push to that remote.

Plain React and CSS, drawn in the browser inside Astro pages; no React Native. Planned for https://coila.app; not online yet.

- `src/web/app/`: the screens, as file routes (`(group)` folders, `[param]` files, `_layout`
  files), read by the router. The router keeps expo-router's names (`router.push`,
  `<Link>`, `<Stack>`, `useLocalSearchParams`): import them from `src/web/router.ts`, which
  re-exports `routing.ts` (route tree, address store, hooks) and `RouterViews.tsx` (components).
- `src/web/ui/`: shared components (buttons, fields, rows, sheets, forms, the cup...).
- `src/web/styles/app.css`: the whole look: tokens, the shell (bottom bar on phones, a rail
  from 700px, a labelled sidebar from 1100px), lists, forms, pages.
- `src/shared/`: data hooks (`api/`), strings, constants and helpers, imported as `@/…`. The
  hooks keep the Android app's names, cache keys and return shapes but call Convex.
- Form state that must survive a trip to a picker screen lives in the query cache
  (`["selected", …]` keys, or `useDraft` in `src/web/ui/draft.ts`).
- `convex/`: the backend. `seed.ts` fills an empty deployment (`npx convex run seed:all`, then `seed:cafes`). Each seed says at its top what it does, and which ones are for dev only.
- `src/web/ui/legal.ts`: the privacy policy and the terms. They say what the app really does: change them with it.

## Run

    npm run dev:convex      # backend: pushes convex/ to the dev deployment named in .env.local
    npx astro dev --port 4342   # app; email links point at 4342 (the backend's SITE_URL)

Smoke test (backend and app running): `npm run smoke` drives headless Chrome through every screen
and fails on a crash, a blank or not-found screen, or a browser error. It takes about nine minutes. Install its driver once:
`npm install --prefix .claude/skills/run-coila`.

Pages: every screen has its own Astro page in `src/pages`, which serves it when it's opened directly (a
link, a refresh, offline) with its title and placeholder. Each one is a frame (`src/layouts/AppPage.astro`)
around the whole app, so from there moving between screens happens in place: nothing reloads, and the menu
stays put. An address with a part that varies (`/drinks/12`) is served by one built page
(`src/pages/drinks/[id]`). `src/web/pages.mjs` lists them for the dev server, the service worker and
`dist/_redirects` (Cloudflare Pages). `functions/` runs there too, for `/@…` addresses only (`public/_routes.json`):
an invite link shared in a chat says who it's from. What a flow must keep through a refresh (the place picked, a form
half filled) is in `src/web/carry.ts`.

## Release

1. `npm run check`, `npm run build` and `npm run smoke` pass, and everything is committed.
2. If `convex/` changed, update the live backend first: `npx convex deploy`. The site needs its new functions, and phones
   still on the old version need the old ones: add fields and functions, don't rename or remove them in the same release.
3. Push to `main`. Cloudflare Pages builds it and puts it on coila.app in a few minutes.

## Offline

The app opens with no signal: a service worker (`public/sw.js`, filled in by `astro.config.mjs`) keeps its pages, code and
fonts on the phone, and every screen shows the last data it loaded, with a line saying how old it is. Coffees logged
offline are sent once there's signal. A place or coffee never opened on the phone says it isn't saved. Signing out clears
it all. Rules for new code are in `AGENTS.md`.

## Email

Sign-up, password reset and sign-in links are emailed through Resend. The sign-up email also has a 6-digit code (`convex/emailCodes.ts`), since its link only works in the browser that signed up. On a dev backend,
`npx convex env set DEV_EMAIL_INBOX 1` keeps them in the `devEmails` table instead; read the
newest with `npx convex run devEmail:latest`. Never set it on the live deployment.

Their words are in `convex/lib/emails.ts`, in the language of the person's account, or of the screen they asked from when
they have none. Titles and buttons are pictures, since mail apps can't load our font: after changing one, draw them again
with `node scripts/email-images.mjs`. Release the site before the backend when pictures are new.

## Changed from the Android app

- Email codes became links (Convex Auth), so "Forgot password" emails a reset link.
- Maps and address lookup are OpenStreetMap: no API keys. There is no weather.
- Sign-up no longer downloads every user's email; it reports a taken email itself.
- "Continue with Google" is there beside email and password (`AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET`, set on
  the backend only). It suggests a username from the person's name.
- Phone notifications are web push (`convex/push.ts`, `pushSend.ts`), with the `VAPID_*` keys set on the backend.
- What members add or correct is looked over by admins (`convex/edits.ts`), and turns that café's coffee bean gold (`convex/lib/caps.ts`). At 10
  approved changes the admins are asked whether that person gets the Coilà bean; with it, corrections go live at once, except a
  place's name and address, and the admins are told of each.

## Writing conventions

- **Live reload:** a `.tsx` file exports only React components (capitalised functions,
  class components). Hooks, constants and helpers go in a sibling `.ts` file
  (`visitDraft.ts` next to `VisitForm.tsx`); otherwise Fast Refresh can't hot-swap the file and
  re-runs everything that imports it. Module state that must survive a hot update (the
  router's address store, the router and auth contexts) lives on `globalThis`.

- **Capitals:** the thing a page is about is set in capitals (a place, coffee or person on its own page, the Calendar month and its totals), as in the Android app. The same names inside lists, rows and sentences stay in normal case.
- **Amounts:** a number of coffees, nothing else: `coffees(3)` ("3 coffees" / "3 cafés") or `coffeeWord(3)` from `src/web/ui/i18n.ts`.
- **Words:** "friends" / "amis", never "mates" (Boilà's word), "buddies" or "followers" on screen. The code still says buddies.
- **Language:** the app starts in French until someone picks English. Every string the web screens add goes through `t("English text")` in `src/web/ui/i18n.ts`, with its French in the `FR` table. The Android app's own strings stay in `src/shared/constants/strings`.
- Every `t("…")` text needs a French entry in `src/web/ui/i18n.ts`. `npm run check:i18n` lists any that are missing (it also runs before `npm run build`). Screen titles in the layouts are translated by the router, so they need entries too.
- Numbers go through `nf()`. French strings use a narrow no-break space before `? ! ; :`.
- Colours come from the tokens in `:root` (`--surface` for cards, `--solid` for dark fills, `--white` only for marks on dark fills); the dark theme overrides them, so don't hard-code light greys.
