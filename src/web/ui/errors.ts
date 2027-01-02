import { t } from "./i18n";

/**
 * What to tell someone when a call fails. Known cases (no network, signed out,
 * a size out of range, a password that doesn't match) get a sentence that says
 * what to do next, in their language; anything else gets `fallback`. The raw
 * message goes to the console for debugging, never on screen.
 */
export function friendlyError(e: unknown, fallback: string): string {
  const raw = String((e as any)?.data?.message ?? (e as any)?.message ?? e ?? "");
  if (raw) console.warn("[coila]", raw);
  if (typeof navigator !== "undefined" && navigator.onLine === false) return t("No connection. Check your signal and try again.");
  if (/network|fetch|websocket|connection|timed? ?out/i.test(raw)) return t("No connection. Check your signal and try again.");
  if (/not signed in|unauthenticated|sign in/i.test(raw)) return t("You've been signed out. Sign in again to carry on.");
  if (/only admins/i.test(raw)) return t("Only admins can change this.");
  if (/has been to this place/i.test(raw)) return t("Someone has been here since, so it can't be deleted.");
  if (/not out any more/i.test(raw)) return t("They're not out any more.");
  if (/too many people/i.test(raw)) return t("You can invite 20 friends at a time.");
  if (/already dealt with/i.test(raw)) return t("Someone already dealt with this one.");
  if (/while you were reading/i.test(raw)) return t("This changed while you were reading. Take another look.");
  if (/already in use/i.test(raw)) return t("This coffee is part of someone's visit, so it can't be removed. You can edit it instead.");
  if (/too many suggestions/i.test(raw)) return t("You have 10 changes waiting for review. Please wait until they've been checked.");
  if (/size|\bml\b/i.test(raw)) return t("Enter a size between 10 and 3000 ml.");
  if (/password/i.test(raw)) return t("That password doesn't match. Try again.");
  if (/not found|doesn't exist|no longer/i.test(raw)) return t("This was deleted in the meantime. Go back and refresh.");
  return fallback;
}
