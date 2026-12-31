/** "à La Strada", "au Flint", "aux 5 Avenues", "chez Noailles"; "at La Strada". Used by the app too: nothing from the server in here. */
export function atPlace(name: string, fr: boolean): string {
  if (!fr) return `at ${name}`;
  const [, first = "", rest = ""] = name.match(/^(\S+)\s+(.+)$/) ?? [];
  const word = first.toLowerCase();
  if (word === "le" || word === "au") return `au ${rest}`;
  if (word === "les" || word === "aux") return `aux ${rest}`;
  if (word === "chez" || word === "à") return `${word} ${rest}`;
  return `à ${name}`;
}
