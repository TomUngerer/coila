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

export const useDrinkList = () => {
	const { language } = useStrings()
	return useQuery<Drink[], Error>({
		queryKey: ["drinks", language],
		queryFn: () => q(api.catalog.drinkList, { language }) as unknown as Promise<Drink[]>,
	})
}

export const useDrinkCount = () => {
	return useQuery({
		queryKey: ["drinks", "count"],
		queryFn: () => q(api.catalog.drinkCount, {}),
	})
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
