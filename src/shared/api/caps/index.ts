import { useAuth } from "@/providers/AuthProvider"
import { api, q } from "@/lib/convex"
import { useQuery } from "@tanstack/react-query"

/** Has the Coilà cap: their corrections go live at once. */
export const useIsEditor = (user: string) =>
	useQuery({ queryKey: ["caps", "editor", user], queryFn: () => q(api.caps.isEditor, { user: user as any }), enabled: !!user })

/** Do your own corrections go live at once? An editor's or an admin's: the forms say "save", not "suggest". */
export const useEditsLive = () => useIsEditor(useAuth().userId ?? "")

/** Someone's bottle caps, newest first. Everyone can see them. */
export const useCaps = (user: string) =>
	useQuery({ queryKey: ["caps", user], queryFn: () => q(api.caps.of, { user: user as any }), enabled: !!user })
