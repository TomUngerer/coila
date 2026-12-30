import type { CapColour } from "../../../../convex/lib/caps"
import useStrings from "@/constants/strings"
import { api, m, mNow, q } from "@/lib/convex"
import { useAuth } from "@/providers/AuthProvider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

export type EditKind = "place" | "drink"
type Hours = { days: number[]; open_time: string; close_time: string }[]
export type EditValue = null | string | number | number[] | Hours
export type ToReview = {
	/** The bottle cap suggested for it, and the one they already have for the same thing that day. */
	cap: CapColour | null
	had: CapColour | null
	id: string
	/** The version read: approving sends it back. */
	at: number
	kind: EditKind
	num: number
	/** Something new, already live, rather than a change. */
	added: boolean
	/** An editor's change, already live: refusing it undoes it. */
	live: boolean
	name: string | null
	username: string | null
	user_id: string
	/** Their edits can be stopped: not an admin, not stopped already. */
	canStop: boolean
	created_at: string
	/** What a place serves: drinks added, or taken off (`gone`). The place itself isn't new. */
	menu?: { num: number; name: string; gone: boolean }[]
	changes: { field: string; from: EditValue; to: EditValue; now?: { value: EditValue } }[]
}

/** What you suggested for this place or drink and is still waiting (null: nothing), in the shape its page uses. */
export const useMyEdit = (kind: EditKind, num: number | null) => {
	const { userId } = useAuth()
	const { language } = useStrings()
	return useQuery({
		queryKey: ["edits", "mine", kind, num, language],
		queryFn: () => q(api.edits.mine, { kind, num: Number(num), language }) as Promise<Record<string, any> | null>,
		enabled: !!num && !!userId,
	})
}

/** After an edit went live: the page, the lists it's in and its hours. */
const useRefresh = () => {
	const queryClient = useQueryClient()
	return () =>
		Promise.all(["location_drinks", "drink_places", "locations", "drinks", "opening_hours", "edits", "caps"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })))
}

/** Sends a form. It's live at once for an admin ("applied"); anyone else's waits for one ("waiting"). */
export const useSubmitEdit = (kind: EditKind, num: number | null) => {
	const refresh = useRefresh()
	return useMutation({
		// With no signal it says so within seconds, rather than wait.
		networkMode: "always",
		mutationFn: (data: Record<string, EditValue>) => mNow(api.edits.submit, { kind, num: Number(num), data }),
		// Not waited for: it's saved, and the page behind catches up by itself.
		onSuccess: () => void refresh(),
	})
}

/** Admins: how many are waiting. */
export const useToReviewCount = () => {
	const { userId } = useAuth()
	return useQuery({ queryKey: ["edits", "count"], queryFn: () => q(api.edits.toReviewCount, {}), enabled: !!userId })
}

export const useToReview = () => {
	const { language } = useStrings()
	return useQuery({ queryKey: ["edits", "review", language], queryFn: () => q(api.edits.toReview, { language }) as Promise<ToReview[]> })
}

export const useReview = () => {
	const refresh = useRefresh()
	return useMutation({
		async mutationFn(x: { id: string; act: "approve"; at: number; cap: CapColour | null } | { id: string; act: "refuse"; reason?: string } | { id: string; act: "remove" }) {
			const id = x.id as any
			if (x.act === "approve") await m(api.edits.approve, { id, at: x.at, cap: x.cap })
			else if (x.act === "refuse") await m(api.edits.refuse, { id, reason: x.reason })
			else await m(api.edits.removeAdded, { id })
		},
		// Also when it failed: someone else may have dealt with it.
		onSettled: refresh,
	})
}

/** Admins: who has the points for the Coilà cap (`asked`), and who has it. */
export const useEditors = (on = true) =>
	useQuery({ queryKey: ["edits", "editors"], queryFn: () => q(api.edits.editors, {}), enabled: on })

/** Admins: give someone the Coilà cap, or not. */
export const useSetEditor = () => {
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		mutationFn: (x: { user: string; editor: boolean }) => mNow(api.edits.setEditor, { user: x.user as any, editor: x.editor }),
		onSettled: () => Promise.all(["edits", "caps", "users", "friends"].map((k) => queryClient.invalidateQueries({ queryKey: [k] }))),
	})
}

/** Admins: who can't add or correct places and drinks. */
export const useStopped = (on = true) =>
	useQuery({ queryKey: ["edits", "stopped"], queryFn: () => q(api.edits.stopped, {}), enabled: on })

export const useSetStopped = () => {
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		mutationFn: (x: { user: string; stopped: boolean }) => mNow(api.edits.setStopped, { user: x.user as any, stopped: x.stopped }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["edits"] }),
	})
}
