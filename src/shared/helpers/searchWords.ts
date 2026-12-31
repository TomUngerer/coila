import { nearMiss } from "@/api/searches/drinkSearch"
import { normalizeString } from "./normalizeString"

/** Said without thinking, and never what sets a name apart. */
const SMALL = new Set(["le", "la", "les", "l", "de", "du", "des", "d", "a", "au", "aux", "et", "en", "un", "une", "the", "of", "at", "and", "in", "rue"])
const split = (text: string) => text.split(/[\s'’\-,./]+/).map(normalizeString).filter(Boolean)

/** What someone typed, as words: "café de la république" is "cafe" and "republique". All of them when they're all small. */
export function searchWords(query: string) {
	const all = split(query)
	const big = all.filter((w) => !SMALL.has(w))
	return big.length ? big : all
}

type Findable = { name: string; address?: string | null; city?: string | null; postcode?: string | null; type?: { name?: string } | null }

/**
 * How well a place answers a search: 0 is not at all. Its name counts most, then its street, postcode and kind, then what
 * it has (`labels`: "terrasse"). Every word has to be found somewhere, in any order. Under 10, a word was one letter off.
 */
export function placeScore(l: Findable, query: string, labels: string[] = []) {
	const whole = normalizeString(query.trim()), name = normalizeString(l.name)
	if (!whole) return 0
	if (name.startsWith(whole)) return 100
	if (name.includes(whole)) return 90
	const words = searchWords(query)
	const names = split(l.name)
	const rest = split([l.address, l.city, l.postcode, l.type?.name].filter(Boolean).join(" "))
	const starts = (list: string[], w: string) => list.some((x) => x.startsWith(w) || (w.length > 3 && x.startsWith(w.replace(/s$/, ""))))
	let score = 0, typo = false
	for (const w of words) {
		if (starts(names, w) || (w.length > 3 && name.includes(w))) score += 30
		else if (starts(rest, w)) score += 20
		else if (starts(labels, w)) score += 15
		else if (w.length >= 4 && names.some((x) => x.length >= 4 && nearMiss(x, w))) { score += 30; typo = true }
		else return 0
	}
	const average = score / words.length
	return typo ? average / 10 : average + 10
}

/** The best first; the ones a letter off only when nothing really matches. */
export function bestPlaces<T extends Findable>(places: T[], score: (l: T) => number): T[] {
	const found = places.map((l) => ({ l, s: score(l) })).filter((x) => x.s > 0)
	const real = found.filter((x) => x.s >= 10)
	return (real.length ? real : found).sort((a, b) => b.s - a.s).map((x) => x.l)
}
