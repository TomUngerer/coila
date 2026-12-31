import { LIST_FRESH } from "@/constants/Data"
import useStrings from "@/constants/strings"
import { api, mNow, q } from "@/lib/convex"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { type DrinkType } from "./drink_type"
import { type Attribute } from "../attributes/attributes"

export type Drink = {
	id: number
	name: string
	updated_at: string
	attributes: Attribute[]
	type: DrinkType
}

export const useDrink = (id: number | null) => {
	const { language } = useStrings()
	return useQuery<Drink, Error>({
		queryKey: ["drinks", id, language],
		queryFn: async () => {
			const d = await q(api.catalog.drink, { id: Number(id), language })
			if (!d) throw new Error("Drink not found")
			return d as unknown as Drink
		},
		enabled: !!id,
	})
}

/** The whole list is long and rarely changes: asked for again after an hour, or at once when you add or correct one. */
const list = (language: string) => ({
	queryKey: ["drinks", language],
	queryFn: () => q(api.catalog.drinkList, { language }) as unknown as Promise<Drink[]>,
	staleTime: LIST_FRESH,
})

export const useDrinkList = () => {
	const { language } = useStrings()
	return useQuery<Drink[], Error>(list(language))
}

export const useDrinkCount = () => {
	const { language } = useStrings()
	return useQuery({ ...list(language), select: (all) => all.length })
}

export const useInsertDrink = () => {
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		async mutationFn(data: any) {
			return await mNow(api.catalog.insertDrink, data)
		},
		onSuccess() {
			void queryClient.invalidateQueries({ queryKey: ["drinks"] })
		},
	})
}
