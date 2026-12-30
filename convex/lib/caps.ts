/** Coffee beans ("caps" in the code, as in Boilà), given for improving places and coffees, never for drinking them. The more roasted, the more it's worth. Used by the app too: nothing from the server in here. */
export const CAPS = { green: 1, blonde: 5, medium: 10, dark: 25, gold: 50 } as const;
export type CapColour = keyof typeof CAPS;
export const COLOURS = Object.keys(CAPS) as CapColour[];

/** With this many points, the admins are asked if someone gets the Coilà bean. */
export const EDITOR_POINTS = 100;

/** Has the Coilà bean: an editor or an admin. Not while they're stopped. */
export const hasCoilaCap = (u: { editor?: "asked" | "yes" | "no"; isAdmin?: boolean; noEdits?: boolean }) => !u.noEdits && (u.editor === "yes" || !!u.isAdmin);

/** What it was for, shown on it: a place, a drink, or what a place serves. */
export type CapFor = "place" | "drink" | "menu";
export const capFor = (e: { kind: "place" | "drink"; menu?: unknown }): CapFor => (e.menu ? "menu" : e.kind);

type Values = Record<string, unknown>;
const filled = (x: unknown) => x !== null && x !== undefined && x !== "" && !(Array.isArray(x) && !x.length);

/** The bean an admin is offered first, by how much was filled in. They judge how good it is; gold only comes from them. */
export function suggestCap(e: { kind: "place" | "drink"; added: boolean; menu?: unknown; changes: { field: string; to: unknown }[] }, now: Values): CapColour {
  if (e.menu) return "green";
  if (e.added) {
    if (e.kind === "drink") return filled(now.type) && filled(now.attributes) ? "medium" : filled(now.type) ? "blonde" : "green";
    const n = [now.type, now.address, now.opening, now.website ?? now.instagram, now.attributes].filter(filled).length;
    return filled(now.opening) && n >= 4 ? "dark" : n >= 3 ? "medium" : n ? "blonde" : "green";
  }
  const fields = e.changes.filter((c) => c.field !== "latitude" && c.field !== "longitude" && filled(c.to)).map((c) => c.field);
  return fields.includes("opening") || fields.length >= 3 ? "blonde" : "green";
}
