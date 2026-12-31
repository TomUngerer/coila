/**
 * An invite link opened signed out: kept while they sign up or in (their email link comes back to this browser), then
 * the app opens it. Only a username and the link's code, if it has one (inviteLink.ts); gone once used, or after a week.
 */
const KEY = "coila-invited";
const WEEK = 7 * 86_400_000;

export function keepInvite() {
  const said = new URLSearchParams(location.search);
  if (!/^\/@[^/]+\/?$/.test(location.pathname) || !(said.get("ponsh") || said.get("ask"))) return;
  try { localStorage.setItem(KEY, JSON.stringify({ to: location.pathname + location.search, at: Date.now() })); } catch { /* blocked storage */ }
}

function read(): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { to: string; at: number } | null;
    return kept && Date.now() - kept.at < WEEK && kept.to.startsWith("/@") ? kept.to : null;
  } catch { return null; }
}

export type Invite = { username: string; code: string | null };
/** Who invited them, and their link's code; none from a picture, which anyone may see: that one only asks. */
export function invite(): Invite | null {
  const to = read(), username = to?.match(/^\/@([^/?]+)/)?.[1];
  return to && username ? { username: decodeURIComponent(username), code: new URLSearchParams(to.split("?")[1]).get("ponsh") } : null;
}
export const invitedBy = () => invite()?.username ?? null;

export function takeInvite() {
  const to = read();
  try { localStorage.removeItem(KEY); } catch { /* blocked storage */ }
  return to;
}
