import useStrings from "@/constants/strings"
import { api, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useQuery } from "@tanstack/react-query"

type Usual = { id: number; name: string } | null

/** What you usually have at home, at work, sitting in and to go, learnt from what you log. Null until it's a habit. */
export const useUsuals = () => {
	const { userId } = useAuth()
	const { language } = useStrings()
	return useQuery({
		queryKey: ["user_visits", userId, "usuals", language],
		queryFn: () => q(api.visits.usuals, { language }) as Promise<{ home: Usual; work: Usual; sit: Usual; go: Usual }>,
		enabled: !!userId,
	})
}
