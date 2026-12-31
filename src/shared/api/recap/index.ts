import { api, q } from "@/lib/convex"
import { periodBounds } from "@/api/visits"
import { useAuth } from "@/providers/AuthProvider"
import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"

/** Your month looked back on. Under "user_visits": a new log or a deleted visit changes it. */
export const useRecap = (month: Date) => {
	const { userId } = useAuth()
	const { start, end } = periodBounds(month, "month")
	return useQuery({
		queryKey: ["user_visits", userId, "recap", format(month, "yyyy-MM")],
		queryFn: () => q(api.recap.month, { start: start.getTime(), end: end.getTime() }),
		enabled: !!userId,
	})
}
