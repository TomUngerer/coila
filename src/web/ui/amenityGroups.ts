import type { Attribute } from "@/api/attributes/attributes";

/** The amenities by heading, in the order they're offered (names as stored). One that isn't here goes under the last. */
const GROUPS: [string, string[]][] = [
  ["Coffee", ["Specialty coffee", "Roasts its own", "Beans to take home", "Plant milk", "Takeaway"]],
  ["To eat", ["Pastries", "Food"]],
  ["Comfort", ["Terrace", "Wi-Fi", "Laptop friendly", "Power sockets", "Air conditioning"]],
  ["Good to know", ["Dog friendly", "Board games", "Cash only", "Wheelchair access", "Accessible toilet"]],
];

export function amenityGroups(all: Attribute[]) {
  const known = new Set(GROUPS.flatMap(([, names]) => names));
  return GROUPS.map(([title, names], i) => ({
    title,
    items: [
      ...names.flatMap((n) => all.find((a) => a.name === n) ?? []),
      ...(i === GROUPS.length - 1 ? all.filter((a) => !known.has(a.name)) : []),
    ],
  })).filter((g) => g.items.length);
}
