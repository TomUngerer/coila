// The seed creates these two first (convex/seed.ts), so they are always 1 and 2.
export const LOCATION_HOME_ID = 1;
export const LOCATION_HOME_NAME = "Home / Shop";
export const LOCATION_AWAY_ID = 2;
export const LOCATION_AWAY_NAME = "Away";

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
