import { useEffect, useState } from "react"
import { api, m } from "@/lib/convex"

/**
 * Tells the backend where the app is, for "a buddy is drinking near you" (rounded and
 * kept there only while fresh; ignored when signed out or with the alerts off).
 * At most every 5 minutes per tab.
 */
function report(pos: GeolocationPosition) {
	try {
		const last = Number(sessionStorage.getItem("coila-pos-at") || 0)
		if (Date.now() - last < 5 * 60_000) return
		sessionStorage.setItem("coila-pos-at", String(Date.now()))
	} catch {
		// No sessionStorage: report anyway.
	}
	m(api.people.reportPosition, { lat: pos.coords.latitude, lng: pos.coords.longitude }).catch(() => {})
}

/** Marseille's Vieux-Port, used when the browser won't share a position. */
const MARSEILLE = { latitude: 43.2951, longitude: 5.3741, accuracy: 0 }

/** The last position this page got: the next screen starts from it instead of waiting again. */
let last: GeolocationPosition | null = null

/** Has the phone already been allowed to say where it is? Browsers that can't tell: no. */
const allowed = async () => {
	try {
		return (await navigator.permissions.query({ name: "geolocation" })).state === "granted"
	} catch {
		return false
	}
}

/** `ask`: false on a screen that can do without, so the phone's question waits for one where it makes sense. */
export function useCoordinates(ask = true) {
	const [location, setLocation] = useState<any>(last)
	const [isLoading, setIsLoading] = useState(!last)
	const [isError, setIsError] = useState(false)
	const [error, setError] = useState<string | null>(null)

	/** Asks the phone; false when it won't say. */
	const locate = async (askIt: boolean) => {
		try {
			if (!askIt && !(await allowed())) throw new Error("Not asked yet")
			const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
				if (!navigator.geolocation) return reject(new Error("This browser can't share a location"))
				navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })
			})
			last = pos
			setLocation(pos)
			report(pos)
			setIsLoading(false)
			return true
		} catch (err) {
			setIsError(true)
			// A refusal or timeout is a GeolocationPositionError, not an Error.
			setError((err as { message?: string })?.message ?? "No location")
			setIsLoading(false)
			return false
		}
	}
	useEffect(() => { void locate(ask) }, [])
	const retry = () => locate(true)

	// No position from the browser: use Marseille quietly rather than show an error.
	if (!location && !isLoading) return { coords: MARSEILLE, isLoading, isError: false, error: null, isDefault: true, retry }
	return { coords: location?.coords || null, isLoading, isError, error, isDefault: false, retry }
}
