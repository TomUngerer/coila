## Development

When starting the dev server, use background mode:

```
astro dev --background --port 4342
```

The port matters: links in emails point at 4342. Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Offline and loading

Coilà works like LMAB here (`~/Sites/roadbook`). New code keeps it that way:

- **Routes:** every screen is its own Astro page. A new one needs two files at the same address: the screen in
  `src/web/app` and its page in `src/pages` (copy a neighbour; `[id]` pages need their `getStaticPaths`). Nothing else
  lists them.
- **Moving between screens never reloads the page:** use `router` or `<Link>`, never `location.href`. The layouts and
  the menu stay mounted; only the screen changes.
- **What the next screen needs** goes in the address, or in react-query under `["selected", …]` or `useDraft`, which
  `src/web/carry.ts` keeps for the flow, through a refresh too (its `FLOW` pattern says which screens belong to one).
  Values must survive JSON.
- **Data:** go through `q`, `m` and `a` in `src/shared/lib/convex.ts` with react-query, never `convex.query` directly.
  They wait for the session, and every answer is saved on the phone (`src/web/offline/saved.ts`), so the screen opens
  offline with nothing to add. Answers must survive JSON (no `Date`, `Map` or `Set`). Something that must not stay on a
  phone goes in `SKIP`.
- **Reading less:** Convex bills every row a query reads, the same one again too. Shared details (type, tags) go
  through `lookUp` (`convex/lib/ids.ts`), never count by reading a whole table, and the full lists of drinks and places stay
  an hour on the phone (`LIST_FRESH`): use `useDrinkList` and `useLocationList`, not a query of your own. To see what each
  request reads: `npx convex logs --success --jsonl` (`databaseReadBytes`). Tests run on the local database only.
- **Personal data on the phone** is cleared on sign-out (`clearSaved`): a new localStorage key holding any goes there too.
- **Loading:** return `<Loading />` (or `<SkeletonList />` inside a page already drawn), never a bare spinner. A new
  screen that isn't a plain list gets its shape in `kindOf` in `src/web/ui/Skeleton.tsx`. That file is also drawn at
  build time: no hooks or browser APIs in it. What never changes (logo, menu, buttons, a screen's title: `TITLES`) is
  drawn for real there, only what is fetched is grey; its words go through `Say`, in every language at once.
- **Already known:** a page opened from a list shows what the list says at once (`src/web/ui/known.ts`); the rest loads below.
- **Nothing jumps:** what a screen shows on opening is asked for at the top of it, all at once, and waited for together
  (`coming`, `src/web/ui/coming.ts`), not by each part once the first answer is in.
- **Code ahead:** the build names each page's code in its HTML (`coila-code-ahead`, `astro.config.mjs`). Screens a tap or
  two away are fetched one by one, only once the first one is filled (`AHEAD` and `NEXT`, `src/web/RouterViews.tsx`): add a busy new one.
- **Changes made with no signal:** only logged coffees wait on the phone (`src/web/ui/pendingDrinks.ts`). Others need a
  connection.
- **The service worker** (`public/sw.js`) runs on the built site only, never on `localhost`.
- **New versions:** `src/web/offline/version.ts` looks for one when the app comes back on screen, then refreshes by itself or
  shows a bar. Never in the middle of a form or a picker: a new one's address must match `FLOW` in `src/web/carry.ts`.

## Look and words

- **Dark styles** go in `@media (prefers-color-scheme: dark)`, which `postcss.config.mjs` rewrites to follow the Theme setting.
  It splits selectors at every comma: no `:is(a, b)` in there. Never use `prefers-color-scheme: light`.
- **Sizes of text** are written in px and `postcss.config.mjs` turns them into rem, so they follow the phone's text size. A box around text
  takes a `min-height`, not a `height`; what can't grow (menu, days, round buttons) is listed there, under `TIGHT`.
- **Pop-ups** go through `src/web/ui/Sheet.tsx`, which holds the page behind still and stands out in the dark.
- **Buttons** that act or change screen use `usePress` (`PressButton`, `PressLink`, `BigButton`), so a quick tap still shows.
- **Movement** has a still version for people who ask for less (`motionPrefs.ts`).
- **Words:** every `t("…")` needs its French in `src/web/ui/i18n.ts`. On screen it's "friends" / "amis", never "mates" or "buddies". A drink is a "coffee", a cap a
  "coffee bean" / "grain de café"; the code keeps Boilà's names.
  More in `README.md`, under Writing conventions.

## Backend and releases

- **Who sees a visit** is decided in `viewer` (`convex/lib/buddies.ts`): every query that returns visits, or anything made
  from them, goes through it.
- **Notifications** are made with `notify` or `notifyAdmins` (`convex/lib/notify.ts`), which also reach phones. A new kind needs
  its words in `convex/push.ts` and the notifications screen, and what it opens in `convex/lib/opens.ts`.
- **What's stored, who sees it, or a new outside service:** update `src/web/ui/legal.ts` in both languages, and its date. A
  new table with someone's data also goes in `purgeBatch` (`convex/account.ts`), so deleting an account clears it.
- **Releasing** (`README.md`, under Release): only when asked, and the backend before the site.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
