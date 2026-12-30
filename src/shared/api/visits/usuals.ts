import useStrings from "@/constants/strings"
import { api, mNow, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

type Usual = { id: number; name: string } | null
export type When = "home" | "sit" | "go"

/** Your coffee at home, at work, sitting in and to go: the regular you chose (`chosen`), or what you log most. Null until it's a habit. */
export const useUsuals = () => {
	const { userId } = useAuth()
	const { language } = useStrings()
	return useQuery({
		queryKey: ["user_visits", userId, "regulars", language],
		queryFn: () => q(api.visits.usuals, { language }) as Promise<{ home: Usual; work: Usual; sit: Usual; go: Usual; chosen: Record<When, number | null> }>,
		enabled: !!userId,
	})
}

/** Choose your regular at home, sitting in or to go, in place of the one before. Null: none. */
export const useSetRegular = () => {
	const { userId } = useAuth()
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		mutationFn: (x: { when: When; drink: number | null }) => mNow(api.visits.setRegular, x),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["user_visits", userId, "regulars"] }),
	})
}
