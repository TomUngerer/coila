/** What a café is called by first: "au Café Meinado", but "à la Brûlerie Moka". */
const HE = /^(café|bar|bistrot?|comptoir|kiosque|salon|restaurant|petit|grand|palais|jardin)$/i;
const SHE = /^(brûlerie|brasserie|boulangerie|pâtisserie|cantine|maison|cafétéria|petite|grande)$/i;

/** The name with its article taken off when French joins it to the word before: "Le Flint" is "au" + "Flint". */
function parts(name: string) {
  const [, first = "", rest = ""] = name.match(/^(\S+)\s+(.+)$/) ?? [];
  const word = first.toLowerCase();
  if (word === "le" || word === "au") return { as: "le", name: rest };
  if (word === "les" || word === "aux") return { as: "les", name: rest };
  if (word === "chez" || word === "à") return { as: word, name: rest };
  if (HE.test(first)) return { as: "le", name };
  if (SHE.test(first)) return { as: "la", name };
  return { as: "", name };
}

/** "à La Strada", "au Flint", "au Café Meinado", "aux 5 Avenues", "chez Noailles"; "at La Strada". Used by the app too: nothing from the server in here. */
export function atPlace(name: string, fr: boolean): string {
  if (!fr) return `at ${name}`;
  const p = parts(name);
  return `${p.as === "le" ? "au" : p.as === "les" ? "aux" : p.as === "la" ? "à la" : p.as || "à"} ${p.name}`;
}

/** "de La Strada", "du Flint", "des 5 Avenues", "de chez Noailles"; "from La Strada". */
export function fromPlace(name: string, fr: boolean): string {
  if (!fr) return `from ${name}`;
  const p = parts(name);
  if (!p.as && /^[aeiouhéèêàâîôû]/i.test(p.name)) return `d'${p.name}`;
  return `${p.as === "le" ? "du" : p.as === "les" ? "des" : p.as === "la" ? "de la" : p.as ? `de ${p.as}` : "de"} ${p.name}`;
}
