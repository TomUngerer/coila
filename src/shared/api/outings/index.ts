import { api, mNow, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

/** A copy saved on the phone from before may lack what's optional here. */
export type Plan = {
	host_id: string
	host: string
	host_name?: string
	/** Said yes; otherwise only invited. */
	going: boolean
	/** The host is there right now, as far as their friends can see. */
	here?: boolean
	/** The host is at another café right now, without having moved the meeting. */
	elsewhere?: string | null
	/** The host has moved the meeting: `from` is where it was, `place` where it is now. */
	moved: boolean
	from?: string | null
	at: string
	/** Who the host is there with right now. */
	mates?: string[]
	mate_names?: string[]
	place: { id: number; name: string; address?: string | null; latitude: number | null; longitude: number | null }
}

/** Someone you've asked out, or who's on the way to you. `dropped`: had said yes. `there`: they've arrived. */
export type Asked = { id: string; name: string; going: boolean; there?: boolean; no?: boolean; dropped?: boolean; cleared?: boolean; place?: number | null; where?: string | null; at?: number }

type Mine = { plans: Plan[]; coming: string[]; asked?: Asked[]; declined?: { host_id: string; host: string }[]; last?: number | null }

/** As many people as can be asked at once (convex/outings.ts). */
export const MAX_INVITED = 20

/** Where you're going, who asked you out, who's on the way to you and who you've asked; refreshed every minute. */
export const useOutings = () => {
	const { userId } = useAuth()
	return useQuery({
		queryKey: ["outings", userId],
		queryFn: () => q(api.outings.mine, { now: Date.now() }) as Promise<Mine>,
		enabled: !!userId,
		refetchInterval: 60_000,
	})
}

/** Now or not at all: with no signal it fails within seconds, instead of being sent once nobody expects it any more. */
const useOutingMutation = <A, R>(mutationFn: (x: A) => Promise<R>) => {
	const queryClient = useQueryClient()
	const refresh = () => Promise.all(["outings", "notifications"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
	return useMutation({
		networkMode: "always",
		mutationFn,
		// Awaited: the button stays busy until the card has changed.
		onSuccess: refresh,
		onError: () => { void refresh() },
	})
}
export const useJoin = () => useOutingMutation((hostId: string) => mNow(api.outings.join, { hostId: hostId as any }))
export const useLeaveOuting = () => useOutingMutation(({ hostId, undo }: { hostId: string; undo?: boolean }) => mNow(api.outings.leave, { hostId: hostId as any, undo }))
export const useClearAsked = () => useOutingMutation(({ userId, undo }: { userId: string; undo?: boolean }) => mNow(api.outings.clear, { userId: userId as any, undo }))
export const useCancelAsked = () => useOutingMutation((userIds: string[]) => mNow(api.outings.cancel, { userIds: userIds as any }))
export const useInviteOut = () => useOutingMutation((x: { place: number; userIds: string[] }) => mNow(api.outings.invite, x as any))

/** The plans Today has a card for: not for the bar you're already in (`at`). */
export const plansShown = (plans: Plan[] | undefined, at?: unknown) => (plans ?? []).filter((p) => p.place.id !== Number(at))
