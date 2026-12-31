// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { listPages, pageFor, patternOf, redirectsFile } from "./src/web/pages.mjs";

/**
 * Coilà is a client-only React app (src/web) with one Astro page per screen (src/pages), talking
 * to Convex. The data hooks shared with the Android app live in src/shared and
 * are imported as "@/…".
 */
const alias = [{ find: /^@\//, replacement: fileURLToPath(new URL("./src/shared/", import.meta.url)) }];

/** In dev, "/drinks/12" serves the page built for all drinks (the host does this with _redirects). */
/** @returns {import("vite").Plugin} */
function varyingPages() {
  return {
    name: "coila-varying-pages",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "/";
        const path = url.split("?")[0];
        const html = (req.headers.accept ?? "").includes("text/html");
        const page = req.method === "GET" && html ? pageFor(path) : null;
        if (page && page !== path) req.url = page + (url.includes("?") ? url.slice(url.indexOf("?")) : "");
        next();
      });
    },
  };
}

/** The build writes dist/_redirects from the same list, so the host and the dev server agree. */
/** @type {import("astro").AstroIntegration} */
const pageRedirects = {
  name: "coila-page-redirects",
  hooks: {
    "astro:build:done": ({ dir }) => writeFileSync(new URL("_redirects", dir), redirectsFile()),
  },
};

/**
 * Each page names all the code its screen needs, so a first visit gets it in one go. Otherwise the browser finds it a wave
 * at a time: the app, then the router, then the screen, then what that uses. After the first visit it's all on the phone.
 */
/** @type {import("astro").AstroIntegration} */
const codeAhead = {
  name: "coila-code-ahead",
  hooks: {
    "astro:build:done": ({ dir, logger }) => {
      const root = fileURLToPath(dir), built = join(root, "_astro"), app = fileURLToPath(new URL("./src/web/app/", import.meta.url));
      const code = new Map(readdirSync(built).filter((f) => f.endsWith(".js")).map((f) => [f, readFileSync(join(built, f), "utf8")]));
      const has = (/** @type {string} */ f) => code.has(f);
      const uses = (/** @type {string} */ f) => [...(code.get(f) ?? "").matchAll(/(?:from|import)\s*["'`]\.\/([^"'`]+\.js)["'`]/g)].map((m) => m[1]).filter(has);
      // The router's own list: which file each screen and layout was built into.
      const builtAs = new Map([...code.values()].flatMap((c) => [...c.matchAll(/["'`]\.\/app\/([^"'`]+\.tsx)["'`]:\(\)=>[^"'`]*import\(["'`]\.\/([^"'`]+)["'`]\)/g)].map((m) => /** @type {[string, string]} */ ([m[1], m[2]]))));
      const screens = /** @type {string[]} */ (readdirSync(app, { recursive: true })).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".tsx") && !/(^|\/)[_+]/.test(f));
      const addressOf = (/** @type {string} */ f) => "/" + f.replace(/\.tsx$/, "").split("/").filter((s) => !s.startsWith("(")).join("/").replace(/(^|\/)index$/, "").replace(/\[(\w+)\]/g, "$1");
      let most = 0;
      for (const { page } of listPages()) {
        const screen = page === "/" ? "(user)/(tabs)/index.tsx" : screens.find((f) => addressOf(f) === page);
        const file = join(root, page === "/" ? "index.html" : `${page}.html`), html = readFileSync(file, "utf8");
        const starts = [...html.matchAll(/(?:component|renderer)-url="\/_astro\/([^"]+)"/g)].map((m) => m[1]);
        if (!screen || !builtAs.has(screen) || starts.length < 2) throw new Error(`No code found for the page ${page}: see coila-code-ahead in astro.config.mjs.`);
        const folders = screen.split("/").map((_, i, all) => [...all.slice(0, i), "_layout.tsx"].join("/"));
        const need = new Set([...starts, ...folders.flatMap((f) => builtAs.get(f) ?? []), builtAs.get(screen) ?? ""]);
        for (const f of need) uses(f).forEach((u) => need.add(u));
        most = Math.max(most, need.size);
        // By a script, which waits for the styles: the placeholder is drawn first, and the code doesn't slow it down.
        const ask = `<script>${JSON.stringify([...need])}.forEach(function(f){var l=document.createElement("link");l.rel="modulepreload";l.href="/_astro/"+f;document.head.append(l)})</script>`;
        writeFileSync(file, html.replace("</body>", () => ask + "</body>"));
      }
      logger.info(`code named ahead on every page, ${most} files at most`);
    },
  },
};

/**
 * Fills in the service worker (public/sw.js) after the build: the pages, the files to keep on the phone, and a cache
 * name made from everything built. Same files, same name; anything changed, a new name and phones refetch.
 */
/** @type {import("astro").AstroIntegration} */
const serviceWorker = {
  name: "coila-service-worker",
  hooks: {
    "astro:build:done": ({ dir, logger }) => {
      const root = fileURLToPath(dir);
      const files = readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => "/" + join(e.parentPath, e.name).slice(root.length).replaceAll("\\", "/").replace(/^\/+/, ""))
        .filter((f) => f !== "/sw.js")
        .sort();
      const small = (/** @type {string} */ f) => statSync(join(root, f)).size < 40_000;
      const keep = files.filter((f) => /^\/_astro\/.+\.(js|css|woff2)$/.test(f) || /^\/fonts\/.+\.(ttf|woff2)$/.test(f) || f === "/manifest.webmanifest" || (/\.(svg|png)$/.test(f) && small(f)));
      const sw = join(root, "sw.js");
      const src = readFileSync(sw, "utf8");
      const hash = createHash("sha256").update(src);
      for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
      const build = hash.digest("hex").slice(0, 12);
      /** @type {Record<string, string>} */
      const fill = { __BUILD__: build, __PAGES__: JSON.stringify(listPages().map(({ route, page }) => [patternOf(route), page])), __FILES__: JSON.stringify(keep) };
      let out = src;
      for (const [name, value] of Object.entries(fill)) {
        if (!out.includes(name)) throw new Error(`sw.js has no ${name} placeholder.`);
        out = out.replaceAll(name, () => value);
      }
      writeFileSync(sw, out);
      logger.info(`service worker: coila-${build}, ${keep.length} files kept`);
    },
  },
};

export default defineConfig({
  integrations: [react(), pageRedirects, codeAhead, serviceWorker] /* the last one goes by the finished pages */,
  // explore.astro → dist/explore.html, served at /explore.
  build: { format: "file" },
  server: { port: 4340 },
  // The toolbar sits over the app's tab bar.
  devToolbar: { enabled: false },
  vite: {
    plugins: [varyingPages()],
    resolve: { alias },
  },
});
