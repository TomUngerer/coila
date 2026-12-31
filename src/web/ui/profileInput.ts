/** The sign-up profile (name, username, date of birth): its shape and checks. */
import { isValidFirstName, isValidLastName, isValidUsername } from "@/helpers/formValidations";

export type ProfileInput = { firstName: string; lastName: string; username: string; dob: string };
export const EMPTY_PROFILE: ProfileInput = { firstName: "", lastName: "", username: "", dob: "" };

export function maxDob() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 15);
  return d.toISOString().slice(0, 10);
}

export type ProfileErrors = Partial<Record<keyof ProfileInput, string>>;

/** What's wrong with each field; nothing in it when everything is fine. */
export function checkProfile(p: ProfileInput): ProfileErrors {
  const bad: ProfileErrors = {};
  const first = isValidFirstName(p.firstName.trim()), last = isValidLastName(p.lastName.trim()), user = isValidUsername(p.username.trim());
  if (!first.isValid) bad.firstName = first.message;
  if (!last.isValid) bad.lastName = last.message;
  if (!user.isValid) bad.username = user.message;
  if (!p.dob) bad.dob = "Enter your date of birth.";
  else if (p.dob > maxDob()) bad.dob = "You must be at least 15 years old.";
  return bad;
}

/** Goes to the first field marked wrong, once it's drawn. */
export const toFirstError = () => requestAnimationFrame(() => document.querySelector<HTMLElement>("form [aria-invalid='true']")?.focus());

/**
 * A free username made from a name: "Éloïse Le Goff" gives eloiselegoff, then eloiselegoff1, eloiselegoff2…
 * Nothing when the name can't make one (another alphabet, too short, rude) or too many are taken.
 */
export async function suggestUsername(name: string, isTaken: (username: string) => Promise<boolean>) {
  const base = name.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[^a-z0-9]/g, "").slice(0, 20);
  if (!isValidUsername(base).isValid) return "";
  for (let n = 0; n < 30; n++) {
    const end = n ? String(n) : "", username = base.slice(0, 20 - end.length) + end;
    if (!(await isTaken(username))) return username;
  }
  return "";
}
