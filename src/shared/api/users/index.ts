import { api, q } from "@/lib/convex"
import { normalizeString } from "@/helpers/normalizeString"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"

/** `code`: from their invite link; the answer's `invites` says if it still makes you buddies. */
export const useUser = (username: string | null, code?: string) => {
	return useQuery({
		queryKey: code ? ["users", username, code] : ["users", username],
		queryFn: async () => {
			if (!username) return null
			const user = await q(api.people.user, { username, ...(code ? { code } : {}) })
			if (!user) throw new Error("No one has that username.")
			return user
		},
		enabled: !!username,
	})
}

type Someone = { user_id: string; username: string; f_name: string; l_name: string; editor?: boolean }

/** The names of people we only have the ids of. */
export const useNamed = (ids: string[]) => {
	const wanted = [...new Set(ids)].sort()
	return useQuery({
		queryKey: ["people-named", ...wanted],
		queryFn: () => q(api.people.named, { ids: wanted as any }) as Promise<Someone[]>,
		enabled: wanted.length > 0,
		placeholderData: keepPreviousData,
	})
}

/** Looks someone up by name or username, from two letters, once typing pauses. `looking`: an answer is on its way. */
export const useFindPeople = (typed: string) => {
	const text = typed.trim().replace(/^@/, "")
	const [asked, setAsked] = useState("")
	useEffect(() => {
		const later = setTimeout(() => setAsked(text), 250)
		return () => clearTimeout(later)
	}, [text])
	const enough = (x: string) => normalizeString(x).length > 1
	const { data, isFetching, error } = useQuery({
		queryKey: ["people-found", asked],
		queryFn: () => q(api.people.findPeople, { text: asked }) as Promise<Someone[]>,
		enabled: enough(asked),
		placeholderData: keepPreviousData,
	})
	const on = enough(text)
	return { found: on ? data ?? [] : [], looking: on && (asked !== text || isFetching), error: on ? error : null }
}
