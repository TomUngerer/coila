import useStrings from "@/constants/strings"
import { api, m, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

/** A café where you've had a coffee, and what you thought of it there (null: not said). */
export type TastedAt = { id: number; location: any; times: number; last: string | null; liked: boolean | null }
export type Taste = { id: string; liked: boolean; drink: { id: number; name: string; type: { name: string } | null }; location: { id: number; name: string } }

/** Where you've had this coffee. Under "user_visits" too: a new log or a deleted visit changes it. */
export const useTastedAt = (drink: number) => {
	const { userId } = useAuth()
	const { language } = useStrings()
	return useQuery({
		queryKey: ["user_visits", userId, "tasted", drink, language],
		queryFn: () => q(api.tastes.places, { drink, language }) as Promise<TastedAt[]>,
		enabled: !!userId && Number.isFinite(drink),
	})
}

/** Someone's rated coffees, newest first: all of yours, or the ones a mate liked. */
export const useTastes = (user: string | null, limit = 10) => {
	const { language } = useStrings()
	return useQuery({
		queryKey: ["tastes", user, limit, language],
		queryFn: () => q(api.tastes.of, { userId: user as any, limit, language }) as Promise<Taste[]>,
		enabled: !!user,
	})
}

/** The cafés where your mates like this coffee, and who does. */
export type MatesLike = { id: number; location: any; users: { user_id: string; username: string }[] }
export const useMatesLike = (drink: number) => {
	const { userId } = useAuth()
	const { language } = useStrings()
	return useQuery({
		queryKey: ["tastes", "mates", userId, drink, language],
		queryFn: () => q(api.tastes.mates, { drink, language }) as Promise<MatesLike[]>,
		enabled: !!userId && Number.isFinite(drink),
	})
}

/** Said in the message after logging one (useLogDrink.ts). */
export const useRate = () => {
	const queryClient = useQueryClient()
	const { userId } = useAuth()
	return useMutation({
		mutationFn: (x: { drink: number; place: number; liked: boolean | null }) => m(api.tastes.set, x),
		onSuccess: () => Promise.all([["tastes"], ["user_visits", userId, "tasted"]].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
	})
}

/** Shown at once, and put back if it couldn't be saved. The rows keep their order until the page is opened again. */
export const useSetTaste = (drink: number) => {
	const queryClient = useQueryClient()
	const { userId } = useAuth()
	const { language } = useStrings()
	const key = ["user_visits", userId, "tasted", drink, language]
	return useMutation({
		mutationFn: ({ place, liked }: { place: number; liked: boolean | null }) => m(api.tastes.set, { drink, place, liked }),
		async onMutate({ place, liked }) {
			await queryClient.cancelQueries({ queryKey: key })
			const before = queryClient.getQueryData<TastedAt[]>(key)
			queryClient.setQueryData<TastedAt[]>(key, (all) => all?.map((x) => (x.id === place ? { ...x, liked } : x)))
			return { before }
		},
		onError: (_e, _x, was) => queryClient.setQueryData(key, was?.before),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tastes"] }),
	})
}
