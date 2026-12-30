import useStrings from "@/constants/strings"
import { api, q } from "@/lib/convex"
import { useQuery } from "@tanstack/react-query"

export type DrinkType = {
	id: number
	name: string
}

export const useDrinkTypeList = () => {
	const { language } = useStrings()
	return useQuery({
		queryKey: ["drink_types", language],
		queryFn: () => q(api.catalog.drinkTypeList, { language }) as Promise<DrinkType[]>,
	})
}
