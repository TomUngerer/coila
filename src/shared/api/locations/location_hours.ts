import { api, q } from "@/lib/convex"
import { useQuery } from "@tanstack/react-query"

export const useLocationOpeningHours = (id: number | null) => {
	return useQuery({
		queryKey: ["opening_hours", `location_${id}`],
		queryFn: () => q(api.places.openingHours, { locationId: Number(id) }),
		enabled: !!id,
	})
}
