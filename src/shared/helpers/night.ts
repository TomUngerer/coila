import { startOfDay, subDays } from "date-fns"

/** A day runs from midnight to midnight (when check-ins end too). Set above 0, a late one would still count for the evening before. */
export const DAY_STARTS = 0

/** The day a moment belongs to (its midnight, for the calendar). */
export const dayOf = (at: Date | string | number) => {
	const d = new Date(at)
	return startOfDay(d.getHours() < DAY_STARTS ? subDays(d, 1) : d)
}

/** The day we're in: it changes at midnight. */
export const thisDay = () => dayOf(new Date())
