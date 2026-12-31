import { api, m, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"



export const useUserRelationships = (
	id: string | null,
	type: "friends" | "followers"
) => {
	return useQuery({
		queryKey: [type, id],
		queryFn: () => q(api.people.relationships, { userId: id as any, type }),
		enabled: !!id,
	})
}

type Person = { id: string; user_id: string; created_at: string; user: { user_id: string; username: string; f_name: string; l_name: string } }

/** Buddies are two people who both said yes. `asked`: they said yes, you haven't answered. `sent`: the other way round. */
export const useBuddies = (id: string | null) => {
	const yes = useUserRelationships(id, "friends")
	const theirs = useUserRelationships(id, "followers")
	const lists = useMemo(() => {
		const mine = (yes.data ?? []) as Person[]
		const others = (theirs.data ?? []) as Person[]
		const a = new Set(mine.map((p) => p.user_id))
		const b = new Set(others.map((p) => p.user_id))
		return { buddies: mine.filter((p) => b.has(p.user_id)), sent: mine.filter((p) => !b.has(p.user_id)), asked: others.filter((p) => !a.has(p.user_id)) }
	}, [yes.data, theirs.data])
	return { ...lists, isPending: yes.isPending || theirs.isPending, error: yes.error ?? theirs.error }
}

/** You and them. `code`: from their invite link, `ask`: from their invite picture (people.ts, follow). */
export const useFriendRelationship = (friendId: string, code?: string, ask?: boolean) => {
	const { userId } = useAuth()
	const queryClient = useQueryClient()
	const { buddies, sent, asked, isPending, error } = useBuddies(userId)
	const has = (list: Person[]) => list.find((p) => p.user_id === friendId)
	const buddy = has(buddies)
	const state: "buddies" | "sent" | "asked" | "none" = buddy ? "buddies" : has(sent) ? "sent" : has(asked) ? "asked" : "none"
	// What you may see of each other changes with it.
	const onSettled = () => Promise.all(["caps", "friends", "followers", "friends_out", "last_person_by_place", "user_visits", "user_visit_drinks", "user_visit_stats"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })))
	const add = useMutation({ mutationFn: () => m(api.people.follow, { friendId: friendId as any, ...(code ? { code } : {}), ...(ask ? { ask } : {}) }), onSettled })
	const remove = useMutation({ mutationFn: () => m(api.people.unfollow, { friendId: friendId as any }), onSettled })
	const refuse = useMutation({ mutationFn: () => m(api.people.decline, { friendId: friendId as any }), onSettled })
	return { state, since: buddy?.created_at, isPending, busy: add.isPending || remove.isPending || refuse.isPending, add: add.mutateAsync, remove: remove.mutateAsync, refuse: refuse.mutateAsync, error }
}

/** Raising a glass to a buddy (convex/cheers.ts). "back": theirs is waiting for yours. "sent": yours is waiting for theirs. */
export const useCheers = (friendId: string) => {
	const queryClient = useQueryClient()
	const key = ["cheers", friendId]
	const { data } = useQuery({ queryKey: key, queryFn: () => q(api.cheers.state, { friendId: friendId as any, now: Date.now() }), refetchInterval: 60_000 })
	const send = useMutation({
		mutationFn: () => m(api.cheers.send, { friendId: friendId as any }),
		onSuccess: () => queryClient.setQueryData(key, "sent"),
		onError: () => queryClient.invalidateQueries({ queryKey: key }),
	})
	return { state: data, busy: send.isPending, send: send.mutateAsync }
}
