/**
 * Coffee beans ("caps" in the code, as in Boilà): one for each café someone goes to, and it roasts as they go back. Never for
 * how many coffees: a café counts once a day. The golden one is for bringing friends in. Used by the app too:
 * nothing from the server in here.
 */
export const COLOURS = ["green", "blonde", "medium", "dark", "gold"] as const;
export type CapColour = (typeof COLOURS)[number];

/** How many visits each roast takes. */
export const ROASTS = { green: 1, blonde: 3, medium: 5, dark: 10 } as const;
const STEPS = Object.entries(ROASTS) as [keyof typeof ROASTS, number][];

/** The bean for a café. Null: never been. */
export const beanFor = (visits: number): CapColour | null => STEPS.findLast(([, n]) => visits >= n)?.[0] ?? null;
/** The next roast, and how many more visits it takes. Null once it's dark. */
export const nextRoast = (visits: number) => {
  const next = STEPS.find(([, n]) => visits < n);
  return next ? { colour: next[0], more: next[1] - visits } : null;
};

/** The golden bean: this many people joined with your invite and are your friends. Kept once earned. */
export const GOLD_INVITES = 5;

/** With this many approved changes, the admins are asked if someone gets the Coilà bean. */
export const EDITOR_CHANGES = 10;

/** Has the Coilà bean: an editor or an admin. Not while they're stopped. */
export const hasCoilaCap = (u: { editor?: "asked" | "yes" | "no"; isAdmin?: boolean; noEdits?: boolean }) => !u.noEdits && (u.editor === "yes" || !!u.isAdmin);
