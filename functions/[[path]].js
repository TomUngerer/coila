/**
 * Runs at Cloudflare Pages for people's pages only (public/_routes.json): an invite link shared in a chat says who it's
 * from. The page is the built one, with other words in its head. Anything unexpected: the page as it was built.
 */
const LINK = /^\/@[^/]+(\/(?:beans|relationships))?\/?$/;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The first name behind an invite link's code; nothing for a wrong one. */
async function inviter(convex, code) {
  const r = await fetch(`${convex}/api/query`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(1500),
    body: JSON.stringify({ path: "people:inviter", args: { code }, format: "json" }),
  });
  const { value } = await r.json();
  return value ? value.f_name || `@${value.username}` : null;
}

export const invitePage = (html, name) => {
  const title = esc(`${name} t'invite à prendre un café`);
  return html
    .replace(/(<meta property="og:title" content=")[^"]*/, (_, a) => a + title)
    .replace(/<title>[^<]*/, () => `<title>${title}`);
};

export async function onRequest(context) {
  const { request, env } = context;
  context.passThroughOnException();
  const url = new URL(request.url), sub = url.pathname.match(LINK);
  if (!sub) return env.ASSETS.fetch(request);
  // _redirects isn't read once a function answers: the built page these addresses share.
  const page = await env.ASSETS.fetch(new Request(new URL(`/users/username${sub[1] ?? ""}`, url), request));
  const code = url.searchParams.get("ponsh");
  if (!code || request.method !== "GET" || page.status !== 200 || !env.PUBLIC_CONVEX_URL) return page;
  const name = await inviter(env.PUBLIC_CONVEX_URL, code).catch(() => null);
  if (!name) return page;
  const headers = new Headers(page.headers);
  for (const h of ["etag", "content-length"]) headers.delete(h);
  return new Response(invitePage(await page.text(), name), { status: 200, headers });
}
