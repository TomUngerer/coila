import { useState, useMemo } from "react"
import { type Drink, useDrinkList } from "../drinks"
import { coffeeWords } from "@/helpers/coffeeWords"
import { normalizeString } from "@/helpers/normalizeString"
import { useDrinkListByLocation } from "../drinks/drinks_by_location"

interface UseDrinkSearchResult {
	query: string
	setQuery: (query: string) => void
	searchResults: Drink[]
	local: Drink[]
	suggestions: Drink[]
	isLoading: boolean
	error: Error | null
}

const useDrinkSearch = (
	locationId: number | undefined,
	maxDrinks = 10,
	/** Higher first; below zero is left out of the suggestions (search still finds it). */
	rank?: (id: number) => number
): UseDrinkSearchResult => {
	const [query, setQuery] = useState("")

	const {
		data: drinksData = [],
		isLoading: drinksIsLoading,
		error: drinksError,
	} = useDrinkList()

	const {
		data: localDrinksData = [],
		isLoading: localDrinksIsLoading,
		error: localDrinksError,
	} = useDrinkListByLocation(locationId)

	const isLoading = drinksIsLoading || localDrinksIsLoading
	const error = drinksError || localDrinksError

	const { local, suggestions, searchResults } = useMemo(() => {
		if (isLoading || error)
			return { local: [], suggestions: [], searchResults: [] }

		const localDrinkIds = new Set(localDrinksData.map((drink) => drink.id))

		const of = (drink: Drink) => rank?.(Number(drink.id)) ?? 0
		const best = (drinks: Drink[]) => [...drinks].sort((a, b) => of(b) - of(a))

		const localList = best(localDrinksData).slice(0, maxDrinks)

		// In the menu's order (espresso first), not by name.
		const suggested = best(drinksData.filter((drink) => !localDrinkIds.has(drink.id) && of(drink) >= 0).sort((a, b) => Number(a.id) - Number(b.id))).slice(0, maxDrinks)

		const normalizedQuery = normalizeString(query)
		// Score each coffee: its name first (the start of it best), then the other words for it and its type; a near miss on the name (one typo) still counts.
		const score = (drink: Drink) => {
			const name = normalizeString(drink.name)
			const q = normalizedQuery
			if (name.startsWith(q)) return 100
			if (name.includes(q)) return 80
			if (coffeeWords(drink.name).split(" ").some((w) => w.startsWith(q)) || coffeeWords(drink.name).includes(q)) return 60
			if (normalizeString(drink.type?.name).includes(q)) return 40
			if (q.length >= 4 && nearMiss(name, q)) return 20
			return 0
		}
		const results =
			normalizedQuery.length > 0
				? drinksData
						.map((drink) => ({ drink, s: score(drink) }))
						// Poured here, or one you like: ahead of the others that match, never instead of matching.
						.filter((x) => x.s > 0)
						.map(({ drink, s }) => ({ drink, s: s + (localDrinkIds.has(drink.id) ? 5 : 0) + of(drink) }))
						.sort((a, b) => b.s - a.s)
						.map((x) => x.drink)
						.slice(0, maxDrinks)
				: []

		return { local: localList, suggestions: suggested, searchResults: results }
	}, [drinksData, localDrinksData, isLoading, error, query, maxDrinks, rank])

	return {
		query,
		setQuery,
		searchResults,
		local,
		suggestions,
		isLoading,
		error: error as Error | null,
	}
}

export default useDrinkSearch

/** Does some stretch of `text` match `q` with at most one letter wrong, missing or extra? */
export function nearMiss(text: string, q: string) {
	for (let i = 0; i <= text.length - q.length + 1; i++) {
		for (const len of [q.length - 1, q.length, q.length + 1]) {
			if (len < 1 || i + len > text.length) continue
			if (withinOne(text.slice(i, i + len), q)) return true
		}
	}
	return false
}
function withinOne(a: string, b: string) {
	if (Math.abs(a.length - b.length) > 1) return false
	let i = 0, j = 0, edits = 0
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) { i++; j++; continue }
		if (++edits > 1) return false
		if (a.length > b.length) i++
		else if (a.length < b.length) j++
		else { i++; j++ }
	}
	return edits + (a.length - i) + (b.length - j) <= 1
}
