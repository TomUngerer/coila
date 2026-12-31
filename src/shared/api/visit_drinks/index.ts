import { api, m, mNow } from "@/lib/convex"
import { useMutation, useQueryClient } from "@tanstack/react-query"

export type UserVisitDrink = {
	drink_id: number
	id: string
	timestamp: string
	name: string
	to_go?: boolean
}

const one = (d: any) =>
	m(api.visits.insertVisitDrink, {
		user_visit_id: d.user_visit_id,
		drink_id: Number(d.drink_id),
		timestamp: d.timestamp,
		to_go: d.to_go || undefined,
	})

export const useInsertVisitDrink = () => {
	const queryClient = useQueryClient()
	return useMutation({
		async mutationFn(data: any) {
			for (const d of Array.isArray(data) ? data : [data]) await one(d)
		},
		async onSuccess() {
			await queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] })
		},
	})
}

export const useInsertUserVisitDrink = () => {
	const queryClient = useQueryClient()
	return useMutation({
		async mutationFn(data: any) {
			return (await one(data.drink)) as { id: string; rate?: boolean }
		},
		async onSuccess() {
			await queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] })
		},
	})
}

/** Remove one logged drink (the toast's "Annuler", or the visit form's bin). */
export const useDeleteVisitDrink = () => {
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		async mutationFn(id: string) {
			await mNow(api.visits.deleteVisitDrink, { id: id as any })
		},
		async onSuccess() {
			await queryClient.invalidateQueries({ queryKey: ["user_visits"] })
			await queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] })
		},
	})
}

const useVisitDrinksMutation = <T,>(mutationFn: (args: T) => Promise<unknown>) => {
	const queryClient = useQueryClient()
	return useMutation({
		networkMode: "always",
		mutationFn,
		async onSuccess() {
			await Promise.all([queryClient.invalidateQueries({ queryKey: ["user_visits"] }), queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] })])
		},
	})
}

/** Remove one or several of a visit's drinks, all or none. */
export const useDeleteVisitDrinks = () =>
	useVisitDrinksMutation(({ visitId, drinks }: { visitId: string; drinks: UserVisitDrink[] }) => mNow(api.visits.deleteVisitDrinks, { visitId: visitId as any, ids: drinks.map((d) => d.id) as any }))

/** Put them back as they were. */
export const useRestoreVisitDrinks = () =>
	useVisitDrinksMutation(({ visitId, drinks }: { visitId: string; drinks: UserVisitDrink[] }) =>
		mNow(api.visits.restoreVisitDrinks, { visitId: visitId as any, drinks: drinks.map((d) => ({ drink_id: Number(d.drink_id), timestamp: d.timestamp, to_go: d.to_go || undefined })) }),
	)

/** Save a visit's drinks from the edit form in one go (keeps, updates, adds, removes). */
export const useSaveVisitDrinks = () => {
	const queryClient = useQueryClient()
	return useMutation({
		async mutationFn({ visitId, drinks }: { visitId: string; drinks: { id?: string; drink_id: number; timestamp: string; to_go?: boolean }[] }) {
			await m(api.visits.saveVisitDrinks, { visitId: visitId as any, drinks })
		},
		async onSuccess() {
			await queryClient.invalidateQueries({ queryKey: ["user_visits"] })
			await queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] })
		},
	})
}
