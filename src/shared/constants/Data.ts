// The seed creates the first two before anything else (convex/seed.ts), so they are always 1 and 2. Work came later: a number no café reaches.
export const LOCATION_HOME_ID = 1;
export const LOCATION_HOME_NAME = "Home";
export const LOCATION_WORK_ID = 1_000_000;
export const LOCATION_WORK_NAME = "Work";
export const LOCATION_AWAY_ID = 2;
export const LOCATION_AWAY_NAME = "Away";
/** The choices at check-in that aren't places. */
export const NOT_PLACES = [LOCATION_HOME_ID, LOCATION_WORK_ID, LOCATION_AWAY_ID];

export type LanguageValues = "en" | "fr";
/** What an account can choose. To the rest of the app, Marseillais is French (useStrings). */
export type AccountLanguage = LanguageValues | "mrs";

/** Each in its own words, whichever one the app is in. `saved`: said once it's picked. Flags: ui/Flag.tsx. */
export const LANGUAGES = [
  { label: "English", value: "en", saved: "Profile updated!" },
  { label: "Français", value: "fr", saved: "Profil mis à jour" },
];
/** For the account's settings only: the sign-in screens keep to the two real ones. */
export const ACCOUNT_LANGUAGES = [...LANGUAGES, { label: "Marseillais", value: "mrs", saved: "C'est Marseille, bébé !" }];

export const GENDERS = [
  { label: "Male", value: "male" },
  { label: "Female", value: "female" },
  { label: "Non binary", value: "non-binary" },
  { label: "Prefer not to say", value: "prefer-not-to-say" },
  { label: "Other", value: "other" },
];
/** How long a phone keeps the full lists of drinks and places before asking again. */
export const LIST_FRESH = 60 * 60 * 1000;
