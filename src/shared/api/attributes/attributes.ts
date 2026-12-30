import { api, q } from "@/lib/convex"
import { useQuery } from "@tanstack/react-query"

export type Attribute = {
	id: number
	name: string
	type: "drink" | "location"
	icon: string
	description?: string
}

/** Every amenity of places and label of drinks. */
export const useAttributes = () => {
	return useQuery<Attribute[]>({
		queryKey: ["attributes", "all"],
		queryFn: () => q(api.catalog.attributeList, {}) as Promise<Attribute[]>,
	})
}

/** Every amenity a place can have. */
export const usePlaceAttributes = () => {
	return useQuery<Attribute[]>({
		queryKey: ["attributes", "all"],
		queryFn: () => q(api.catalog.attributeList, {}) as Promise<Attribute[]>,
		select: (all) => all.filter((a) => a.type === "location"),
	})
}

/** What a drink can be labelled: decaf, no milk… */
export const useDrinkAttributes = () => {
	return useQuery<Attribute[]>({
		queryKey: ["attributes", "all"],
		queryFn: () => q(api.catalog.attributeList, {}) as Promise<Attribute[]>,
		select: (all) => all.filter((a) => a.type === "drink"),
	})
}

export const useAttributeByIds = (ids: number[]) => {
	return useQuery<Attribute[]>({
		queryKey: ["attributes", ids],
		queryFn: () => q(api.catalog.attributesByIds, { ids: (ids ?? []).map(Number) }) as Promise<Attribute[]>,
	})
}
