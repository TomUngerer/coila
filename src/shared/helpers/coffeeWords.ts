import { normalizeString } from "./normalizeString"

/** Coffees keep the name they're ordered by here. These are the other words someone might search them by. */
const WORDS: Record<string, string> = {
	Espresso: "expresso petit noir short black",
	Ristretto: "serre court short",
	"Double espresso": "expresso doppio",
	"Allongé": "long black lungo",
	Americano: "long black",
	"Déca": "decaf decafeine",
	"Café turc": "turkish oriental arabe",
	Noisette: "macchiato piccolo",
	Cortado: "piccolo gibraltar",
	Latte: "lait milk",
	"Café crème": "creme white coffee",
	"Café au lait": "milk white coffee",
	"Café filtre": "filter coffee drip batch brew",
	V60: "pour over filtre filter hario",
	"Café piston": "french press cafetiere",
	"Cold brew": "iced glace infuse froid",
	"Latte glacé": "iced latte",
	"Americano glacé": "iced americano coffee",
	"Frappé": "iced glace grec greek",
	"Café vietnamien": "vietnamese iced lait concentre condensed milk",
	Mocha: "moka chocolat chocolate",
	"Café viennois": "viennese whipped cream chantilly",
	Affogato: "glace ice cream",
	"Café gourmand": "dessert",
}
const BY_NAME = new Map(Object.entries(WORDS).map(([name, words]) => [normalizeString(name), normalizeString(words)]))

export const coffeeWords = (name: string) => BY_NAME.get(normalizeString(name)) ?? ""
