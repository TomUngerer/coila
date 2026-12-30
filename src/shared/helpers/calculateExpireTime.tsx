import { DAY_STARTS } from "./night"

/** When a check-in made then ends: the next time a new day starts. */
export function calculateExpireTime(at: Date) {
	const ends = new Date(at)
	ends.setHours(DAY_STARTS, 0, 0, 0)
	if (ends <= at) ends.setDate(ends.getDate() + 1)
	return ends.toISOString()
}
