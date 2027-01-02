import { LIST_FRESH, NOT_PLACES } from "@/constants/Data"
import useStrings from "@/constants/strings"
import { api, mNow, q } from "@/lib/convex"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type LocationType } from "./location_type"
import { useSetSelectedLocation } from "../selected"

export type Location = {
	id: number
	name: string
	address: string | null
	city?: string | null
	postcode?: string | null
	wifi?: string | null
	website?: string | null
	instagram?: string | null
	latitude: number | null
	longitude: number | null
	attributes: number[]
	type: LocationType | null
	distance?: number
	/** Only in the whole list, and only when they're known. */
	hours?: { days: number[]; open_time: string; close_time: string }[]
}

export const useLocation = (id: number | null) => {
	const { language } = useStrings()
	return useQuery<Location, Error>({
		queryKey: ["locations", id, language],
		queryFn: async () => {
			const data = await q(api.places.location, { id: Number(id), language })
			if (!data) throw new Error(`No location found with id: ${id}`)
			return data as unknown as Location
		},
		enabled: !!id,
	})
}

/** The whole list is long and rarely changes: asked for again after an hour, or at once when you add or correct one. */
const list = (language: string) => ({
	queryKey: ["locations", language],
	queryFn: () => q(api.places.locationList, { language }) as unknown as Promise<Location[]>,
	staleTime: LIST_FRESH,
})

export const useLocationList = () => {
	const { language } = useStrings()
	return useQuery<Location[], Error>(list(language))
}

type Mapped = Location & { latitude: number; longitude: number }
const onTheMap = (all: Location[]) => all.filter((l): l is Mapped => l.latitude !== null && l.longitude !== null)
/** The same list, without the places that aren't on the map. */
export const useMappedLocations = () => {
	const { language } = useStrings()
	return useQuery({ ...list(language), select: onTheMap })
}

export const useLocationCount = () => {
	const { language } = useStrings()
	return useQuery({ ...list(language), select: (all) => all.filter((l) => !NOT_PLACES.includes(l.id)).length })
}

export const useLocationListByIds = (locationIds: number[]) => {
	const { language } = useStrings()
	return useQuery<Location[]>({
		queryKey: ["locations", language, locationIds],
		queryFn: () => q(api.places.locationListByIds, { ids: (locationIds ?? []).map(Number), language }) as unknown as Promise<Location[]>,
	})
}

/** An admin may delete this place: nobody's been, and it isn't home, work or away. False for everyone else. */
export const useLocationDeletable = (id: number, enabled: boolean) =>
	useQuery({
		queryKey: ["locations", id, "deletable"],
		queryFn: () => q(api.places.deletable, { id }),
		enabled,
	})

/** Gone for everyone: the list is asked for again at once, not in an hour. */
export const useDeleteLocation = () => {
	const queryClient = useQueryClient()
	return useMutation<null, Error, number>({
		mutationFn: (id) => mNow(api.places.deleteLocation, { id }),
		onSuccess(_done, id) {
			queryClient.removeQueries({ queryKey: ["locations", id] })
			void queryClient.invalidateQueries({ queryKey: ["locations"] })
		},
	})
}

export const useInsertLocation = () => {
	const { language } = useStrings()
	const queryClient = useQueryClient()
	const setSelectedLocation = useSetSelectedLocation()
	return useMutation<Location, Error, { data: Location; opening: any[] }>({
		networkMode: "always",
		async mutationFn({ data, opening }) {
			return (await mNow(api.places.insertLocation, { data, opening, language })) as unknown as Location
		},
		onSuccess(newLocation) {
			void queryClient.invalidateQueries({ queryKey: ["locations"] })
			queryClient.setQueryData(["locations", newLocation.id], newLocation)
			setSelectedLocation({ id: newLocation.id, name: newLocation.name })
		},
	})
}
