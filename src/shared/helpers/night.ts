import { startOfDay, subDays } from "date-fns"

/** A day runs from 4 in the morning to 4 the next (when check-ins end too): a late one still counts for the evening, and the first coffee for the new day. */
export const DAY_STARTS = 4

/** The day a moment belongs to (its midnight, for the calendar): 1 a.m. on the 28th is still the 27th. */
export const dayOf = (at: Date | string | number) => {
	const d = new Date(at)
	return startOfDay(d.getHours() < DAY_STARTS ? subDays(d, 1) : d)
}

/** The day we're in: still yesterday until 4 in the morning. */
export const thisDay = () => dayOf(new Date())
