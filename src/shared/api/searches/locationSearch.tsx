import { useState, useMemo } from "react"
import { useNearbyLocations } from "../locations/nearby_locations"
import { type Location, useLocationList } from "../locations"
import { useMeBeenLocationsList } from "../been/locations"
import { normalizeString } from "@/helpers/normalizeString"
import { useLocalSearchParams } from "../../../web/router"
import { NOT_PLACES } from "@/constants/Data"

/** Places come back flat, with how far they are (nearby_locations.ts). */
type NearLocation = Location & { distance?: number }

type LocationSearchResult = {
	query: string
	setQuery: (query: string) => void
	searchResults: NearLocation[]
	/** The nearest, closest first; empty when the phone doesn't say where it is. */
	nearby: NearLocation[]
	/** Still finding out where the phone is. */
	locating: boolean
	/** Places you've been that aren't nearby, the latest first. */
	been: Location[]
	suggestions: Location[]
	/** The phone didn't say where it is: asks it again, false if it still won't. */
	unlocated: boolean
	locate: () => Promise<boolean>
	isLoading: boolean
	error?: Error
}

const NEARBY = 5
const BEEN = 5
const RESULTS = 20
const special = (id: number) => NOT_PLACES.includes(Number(id))
/** What members like most, then the cafés we can say most about: better than the start of the alphabet. */
const known = (l: any) => (l.favourite_count ?? 0) * 100 + (l.attributes?.length ?? 0)

const useLocationSearch = ({ exclude }: { exclude?: number } = {}): LocationSearchResult => {
	const { neq } = useLocalSearchParams<{ neq?: string }>()
	const [query, setQuery] = useState("")
	const { data: all, error: allError, isPending } = useLocationList()
	const near = useNearbyLocations(NEARBY + 3)
	const { data: beenIds } = useMeBeenLocationsList()
	const error = (allError ?? near.error ?? undefined) as Error | undefined
	const isLoading = isPending || near.isLoading

	const lists = useMemo(() => {
		if (!all || isLoading || error) return { nearby: [], been: [], suggestions: [], searchResults: [] }
		const out = new Set([...(neq?.split(",") ?? []).map(Number), Number(exclude ?? NaN)])
		const places = (all as Location[]).filter((l) => !special(l.id) && !out.has(l.id))
		const nearby = (near.isDefault ? [] : (near.data as unknown as NearLocation[])).filter((l) => !out.has(l.id)).slice(0, NEARBY)
		const shown = new Set(nearby.map((l) => l.id))
		// The last one you were in first.
		const byId = new Map(places.map((l) => [l.id, l]))
		const been = [...new Set([...(beenIds?.visited ?? []), ...(beenIds?.ticked ?? [])])]
			.flatMap((id) => (shown.has(id) ? [] : (byId.get(id) ?? [])))
			.slice(0, BEEN)
		for (const l of been) shown.add(l.id)

		const wanted = normalizeString(query)
		const distances = new Map(nearby.map((l) => [l.id, l.distance]))
		const score = (l: Location) => {
			const name = normalizeString(l.name)
			if (name.startsWith(wanted)) return 3
			if (name.includes(wanted)) return 2
			return [l.address, l.type?.name].some((x) => normalizeString(x || "").includes(wanted)) ? 1 : 0
		}
		const searchResults = wanted
			? places
					.map((l) => ({ l: { ...l, distance: distances.get(l.id) }, s: score(l) }))
					.filter((x) => x.s > 0)
					.sort((a, b) => b.s - a.s)
					.slice(0, RESULTS)
					.map((x) => x.l)
			: []
		return { nearby, been, suggestions: places.filter((l) => !shown.has(l.id)).sort((a, b) => known(b) - known(a)).slice(0, 5), searchResults }
	}, [all, near.data, near.isDefault, beenIds, isLoading, error, query, neq, exclude])

	return { query, setQuery, ...lists, locating: near.locating, unlocated: near.isDefault, locate: near.retry, isLoading, error }
}

export default useLocationSearch
