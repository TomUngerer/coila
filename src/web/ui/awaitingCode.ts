/** Signed up, but the code from the email isn't typed yet: a phone may reload the page while they're in their inbox. */
const KEY = "coila-code";
const HOUR = 3600_000; // as long as the code lasts (emailCodes.ts)

export function awaitCode(email: string | null) {
  try { email ? localStorage.setItem(KEY, JSON.stringify({ email, at: Date.now() })) : localStorage.removeItem(KEY); } catch { /* blocked storage */ }
}
export function awaitedCode(): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { email: string; at: number } | null;
    return kept && Date.now() - kept.at < HOUR ? kept.email : null;
  } catch { return null; }
}
