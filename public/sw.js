// Coilà service worker (after LMAB's): keeps the app itself on the phone, so it opens at once and with no signal.
// Data comes from Convex and is never cached here (its copies: src/web/offline/saved.ts).
// The build fills in the placeholders (astro.config.mjs): __BUILD__ is a fingerprint of the built site, so every
// deploy that changes the app gets a fresh cache.
const CACHE = 'coila-__BUILD__';
// Every page, as [pattern of the addresses it serves, page], and the "not found" one (src/web/pages.mjs).
const PAGES = __PAGES__;
const NOT_FOUND = '/404';
// All of the app's code and styles (every screen is loaded on demand, so all of them), and its fonts and icons.
const FILES = __FILES__;

const isPage = (res) => (res.headers.get('content-type') || '').includes('text/html');
const pageFor = (pathname) => {
  const path = pathname.replace(/\/+$/, '') || '/';
  return PAGES.find(([pattern]) => new RegExp(pattern).test(path))?.[1] ?? NOT_FOUND;
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all([
      c.addAll([...PAGES.map(([, page]) => page), NOT_FOUND].map((page) => new Request(page, { cache: 'reload' }))),
      // Hashed names: a file the build before already had is copied from its cache, not downloaded again.
      ...FILES.map((url) => (url.startsWith('/_astro/') ? caches.match(url) : Promise.resolve())
        .then((hit) => (hit && !isPage(hit) ? hit : fetch(url)))
        .then((res) => {
          if (!res.ok || isPage(res)) throw new Error(`${url} not saved`); // installed again at the next open
          return c.put(url, res);
        })),
    ])).then(() => self.skipWaiting()),
  );
});

// The build before this one is kept, the others dropped: a page still running it finds its code here, not on the server.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => {
        const older = keys.filter((k) => k !== CACHE && k.startsWith('coila-'));
        const keep = older[older.length - 1];
        return Promise.all(older.filter((k) => k !== keep).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Pages: the phone's copy at once, then fetched again in the background for next time. A page is only the frame.
  if (req.mode === 'navigate') {
    const page = pageFor(url.pathname);
    const fresh = fetch(req).then((res) => {
      if (res.ok && isPage(res) && !res.redirected) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(page, copy)));
      }
      return res;
    });
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith(caches.open(CACHE).then((c) => c.match(page)).then((hit) => hit ?? fresh));
    return;
  }

  // Code, fonts and pictures: the copy first. An HTML answer to one of these is the host's catch-all page standing in
  // for a file it doesn't have (yet): never kept, and asked for once more past the browser's own cache.
  if (req.headers.has('range')) return;
  if (url.pathname.startsWith('/_astro/') || /\.(ttf|woff2|svg|png|webp|jpe?g|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(url.pathname).then((hit) => {
        if (hit && !isPage(hit)) return hit;
        return fetch(req).then((res) => (isPage(res) ? fetch(req, { cache: 'reload' }) : res)).then((res) => {
          if (res.ok && !isPage(res)) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy)));
          }
          return res;
        });
      }),
    );
  }
});

// Notifications from the server (convex/pushSend.ts). iPhones stop allowing them if one arrives and nothing is shown.
self.addEventListener('push', (event) => {
  let n = {};
  try { n = event.data.json(); } catch { /* shown without its words */ }
  event.waitUntil(Promise.all([
    self.registration.showNotification('Coilà', { body: n.body || '', tag: n.tag, icon: '/app-icons/icon-192.png', badge: '/app-icons/badge.png', data: { url: n.url || '/notifications' } }),
    self.clients.matchAll({ type: 'window' }).then((all) => all.forEach((c) => c.postMessage({ coila: 'news' }))),
  ]));
});

// A tap: the app already open goes to the screen, or it opens there.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/notifications';
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (all) => {
    const app = all.find((c) => c.focused) ?? all[0];
    if (!app) return self.clients.openWindow(url);
    app.postMessage({ coila: 'open', url });
    return app.focus();
  }));
});
