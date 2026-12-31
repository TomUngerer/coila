import type { CapColour } from "../../../../convex/lib/caps"
import { api, m, mNow, q } from "@/lib/convex"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/providers/AuthProvider"

export type Notification = {
	id: string
	body: string
	kind: "follow" | "buddies" | "with" | "nearby" | "review" | "join" | "invite" | "moved" | "off" | "dropped" | "there" | "edit_ok" | "edit_no" | "cap" | "invited" | "gold" | "editor" | "editor_ask" | "live_edit" | "live_add" | "cheers" | "cheers_back" | null
	actor: string | null
	/** "cheers", "cheers_back": who, to answer them. */
	actor_id?: string | null
	place: string | null
	/** "nearby": the place's id, the drink and how far it was (rounded to 100 m). */
	place_id: number | null
	drink: string | null
	metres: number | null
	/** "edit_ok", "edit_no": the drink it was about (or place_id), and why it wasn't kept. */
	drink_id: number | null
	reason: string | null
	/** "edit_ok", "cap": the bottle cap it earned, and what for. */
	cap?: CapColour | null
	created_at: string
	/** Opened, or ticked off with the rest. */
	read: boolean
	/** Shown in the list since it came. */
	seen: boolean
}

/** Your notifications, newest first; refreshed every minute for the menu's dot. */
export const useNotifications = () => {
	const { userId } = useAuth()
	return useQuery({
		queryKey: ["notifications", userId],
		queryFn: () => q(api.people.notifications, {}) as Promise<Notification[]>,
		enabled: !!userId,
		refetchInterval: 60_000,
	})
}

/** How many are unread: the dot on the bell. */
export const useUnreadCount = () => {
	const { data = [] } = useNotifications()
	return data.filter((n) => !n.read).length
}

/** The list is on screen. */
export const useSeeNotifications = () => {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => m(api.people.seeNotifications, {}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
	})
}

/** One was opened: read at once here, then on the server. */
export const useReadNotification = () => {
	const { userId } = useAuth()
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: string) => m(api.people.readNotification, { id }),
		onMutate: (id) => {
			queryClient.setQueryData<Notification[]>(["notifications", userId], (all) => all?.map((n) => (n.id === id ? { ...n, read: true } : n)))
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
	})
}

/** Back with the unread ones: at once here, then on the server. */
export const useUnreadNotification = () => {
	const { userId } = useAuth()
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		mutationFn: (id: string) => mNow(api.people.unreadNotification, { id: id as any }),
		onMutate: (id) => {
			queryClient.setQueryData<Notification[]>(["notifications", userId], (all) => all?.map((n) => (n.id === id ? { ...n, read: false, seen: true } : n)))
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
	})
}

export const useMarkNotificationsRead = () => {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => m(api.people.markNotificationsRead, {}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
	})
}

export const useDeleteNotification = () => {
	const { userId } = useAuth()
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: string) => m(api.people.deleteNotification, { id: id as any }),
		onSuccess: (_, id) => {
			queryClient.setQueryData<Notification[]>(["notifications", userId], (all) => all?.filter((n) => n.id !== id))
		},
	})
}
