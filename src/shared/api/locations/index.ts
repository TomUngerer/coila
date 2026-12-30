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

export const useLocationList = () => {
	const { language } = useStrings()
	return useQuery<Location[], Error>({
		queryKey: ["locations", language],
		queryFn: () => q(api.places.locationList, { language }) as unknown as Promise<Location[]>,
	})
}

export const useLocationCount = () => {
	return useQuery({
		queryKey: ["locations", "count"],
		queryFn: () => q(api.places.locationCount, {}),
	})
}

export const useLocationListByIds = (locationIds: number[]) => {
	const { language } = useStrings()
	return useQuery<Location[]>({
		queryKey: ["locations", language, locationIds],
		queryFn: () => q(api.places.locationListByIds, { ids: (locationIds ?? []).map(Number), language }) as unknown as Promise<Location[]>,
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
