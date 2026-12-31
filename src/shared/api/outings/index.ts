import { api, m, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

export type Plan = {
	host_id: string
	host: string
	/** Said yes; otherwise only invited. */
	going: boolean
	/** The host has moved to another bar since: `place` is that one. */
	moved: boolean
	at: string
	/** Who the host is there with right now. A copy saved on the phone from before has none. */
	mates?: string[]
	place: { id: number; name: string; latitude: number | null; longitude: number | null }
}

/** Someone you've asked out, or who's on the way to you. A copy saved on the phone from before has none. */
export type Asked = { id: string; name: string; going: boolean; no?: boolean; cleared?: boolean; place?: number | null; where?: string | null; at?: number }

/** Where you're going, who asked you out, who's on the way to you and who you've asked; refreshed every minute. */
export const useOutings = () => {
	const { userId } = useAuth()
	return useQuery({
		queryKey: ["outings", userId],
		queryFn: () => q(api.outings.mine, { now: Date.now() }) as Promise<{ plans: Plan[]; coming: string[]; asked?: Asked[] }>,
		enabled: !!userId,
		refetchInterval: 60_000,
	})
}

const useOutingMutation = <A, R>(mutationFn: (x: A) => Promise<R>) => {
	const queryClient = useQueryClient()
	// Awaited: the button stays busy until the card has changed.
	return useMutation({ mutationFn, onSettled: () => queryClient.invalidateQueries({ queryKey: ["outings"] }) })
}
export const useJoin = () => useOutingMutation((hostId: string) => m(api.outings.join, { hostId: hostId as any }))
export const useLeaveOuting = () => useOutingMutation(({ hostId, undo }: { hostId: string; undo?: boolean }) => m(api.outings.leave, { hostId: hostId as any, undo }))
export const useClearAsked = () => useOutingMutation((userId: string) => m(api.outings.clear, { userId: userId as any }))
export const useInviteOut = () => useOutingMutation((x: { place: number; userIds: string[] }) => m(api.outings.invite, x as any))

/** The plans Today has a card for: three at most, and not for the bar you're already in (`at`). */
export const plansShown = (plans: Plan[] | undefined, at?: unknown) => (plans ?? []).filter((p) => p.place.id !== Number(at)).slice(0, 3)
