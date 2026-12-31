import { DAY_STARTS, thisDay } from "@/helpers/night"
import { api, mNow, q } from "@/lib/convex"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
	addDays,
	setHours,
	subMilliseconds,
	endOfDay,
	endOfMonth,
	endOfWeek,
	endOfYear,
	format,
	startOfDay,
	startOfMonth,
	startOfWeek,
	startOfYear,
} from "date-fns"

/** Convex ids are strings; anything else (a stale link) finds nothing. */
const looksLikeId = (id: unknown) => typeof id === "string" && /^[a-z0-9]{20,}$/.test(id)

export const useUserVisit = (id: string) => {
	return useQuery({
		queryKey: ["user_visits", id],
		queryFn: async () => {
			if (!looksLikeId(id)) return {}
			return ((await q(api.visits.visit, { id: id as any })) ?? {}) as any
		},
		enabled: !!id,
	})
}

export function periodBounds(date: Date, period: "day" | "week" | "month" | "year") {
	const [start, end] =
		period === "day" ? [startOfDay(date), endOfDay(date)]
		: period === "week" ? [startOfWeek(date, { weekStartsOn: 1 }), endOfWeek(date, { weekStartsOn: 1 })]
		: period === "month" ? [startOfMonth(date), endOfMonth(date)]
		: [startOfYear(date), endOfYear(date)]
	// Each day runs until 4 the next morning. For "today", pass thisDay(), not the time it is.
	return { start: setHours(start, DAY_STARTS), end: subMilliseconds(setHours(startOfDay(addDays(end, 1)), DAY_STARTS), 1) }
}

export const useUserVisitListByPeriod = (
	userId: string | null,
	date: Date,
	period: "day" | "week" | "month" | "year"
) => {
	const { start, end } = periodBounds(date, period)
	return useQuery({
		queryKey: [
			"user_visits",
			userId,
			period === "day"
				? format(date, "dd/MM/yyyy")
				: period === "week"
				? { weekStart: start, weekEnd: end }
				: period === "month"
				? format(date, "MM/yyyy")
				: format(date, "yyyy"),
		],
		queryFn: () =>
			q(api.visits.visitsByPeriod, { userId: (userId as any) ?? null, start: start.getTime(), end: end.getTime() }) as Promise<any>,
		enabled: !!userId || !!date,
	})
}

/** Days out before today: 0, 1, or 2 for "more". */
export const useDaysOutBefore = (userId: string | null) => {
	const { start } = periodBounds(thisDay(), "day")
	return useQuery({
		queryKey: ["user_visits", userId, "days_before", format(start, "dd/MM/yyyy")],
		queryFn: () => q(api.visits.daysOutBefore, { before: start.getTime() }) as Promise<number>,
		enabled: !!userId,
	})
}

export const useUserVisitLatest = (userId: string | null) => {
	return useQuery({
		queryKey: ["user_visits", userId, "latest"],
		queryFn: async () => ((await q(api.visits.latestVisit, { userId: userId as any })) ?? {}) as any,
		enabled: !!userId,
	})
}

export const useUserVisitCurrent = (userId: string | null) => {
	return useQuery({
		queryKey: ["user_visits", userId, "current"],
		queryFn: () => q(api.visits.currentVisit, { userId: userId as any, now: Date.now() }) as Promise<any>,
		enabled: !!userId,
	})
}

function useInvalidateVisits() {
	const queryClient = useQueryClient()
	return async () => {
		await queryClient.invalidateQueries({ queryKey: ["user_visits"] })
		await queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] })
		// A check-in makes the place "been".
		await queryClient.invalidateQueries({ queryKey: ["been_locations"] })
		// And roasts its bean.
		await queryClient.invalidateQueries({ queryKey: ["caps"] })
	}
}

const visitFields = (visit: any) => ({
	timestamp: visit.timestamp,
	location_id: visit.location_id !== undefined ? Number(visit.location_id) : undefined,
	expires: visit.expires,
	is_private_session: visit.is_private_session,
	attendee_ids: visit.attendee_ids,
	where: visit.where,
})

export const useInsertUserVisit = () => {
	const invalidate = useInvalidateVisits()
	return useMutation({
		networkMode: "always",
		async mutationFn(visit: any) {
			return await mNow(api.visits.insertVisit, visitFields(visit))
		},
		onSuccess: invalidate,
	})
}

export const useUpdateUserVisit = () => {
	const invalidate = useInvalidateVisits()
	return useMutation({
		networkMode: "always",
		async mutationFn(visit: any) {
			return await mNow(api.visits.updateVisit, { id: visit.id, ...visitFields(visit) })
		},
		onSuccess: invalidate,
	})
}

export const useDeleteUserVisit = () => {
	const invalidate = useInvalidateVisits()
	return useMutation({
		networkMode: "always",
		async mutationFn(id: string) {
			await mNow(api.visits.deleteVisit, { id: id as any })
		},
		onSuccess: invalidate,
	})
}

export type FriendOut = { user_id: string; username: string; name?: string; location: { id: number; name: string; label?: string }; since: string }

/** Friends who checked in or drank somewhere within the hour, not privately; refreshed every two minutes. */
export const useFriendsOut = (userId: string | null) => {
	const minute = Math.floor(Date.now() / 60_000) * 60_000
	return useQuery({
		queryKey: ["friends_out", userId],
		queryFn: () => q(api.visits.friendsOut, { now: minute }) as Promise<FriendOut[]>,
		enabled: !!userId,
		refetchInterval: 120_000,
	})
}

export type PlacePerson = { location_id: number; username: string; here: boolean; since: string }

/** Who is at each place, or was there last, for the Explore map's cards. */
export const useLastPersonByPlace = () =>
	useQuery({
		queryKey: ["last_person_by_place"],
		queryFn: () => q(api.visits.lastPersonByPlace, { now: Math.floor(Date.now() / 60_000) * 60_000 }) as Promise<PlacePerson[]>,
		refetchInterval: 60_000,
	})
