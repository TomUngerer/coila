import { useAuth } from "@/providers/AuthProvider"
import { api, q } from "@/lib/convex"
import { useQuery } from "@tanstack/react-query"

/** Has the Coilà bean: their corrections go live at once. */
export const useIsEditor = (user: string) =>
	useQuery({ queryKey: ["caps", "editor", user], queryFn: () => q(api.caps.isEditor, { user: user as any }), enabled: !!user })

/** Do your own corrections go live at once? An editor's or an admin's: the forms say "save", not "suggest". */
export const useEditsLive = () => useIsEditor(useAuth().userId ?? "")

/** Someone's coffee beans, one for each café, the most roasted first. Who sees what: convex/caps.ts. */
export const useCaps = (user: string) =>
	useQuery({ queryKey: ["caps", "beans", user], queryFn: () => q(api.caps.of, { user: user as any }), enabled: !!user })

/** The golden bean: whether someone has it and, on your own, how many of the people you invited are friends so far. */
export const useGolden = (user: string) =>
	useQuery({ queryKey: ["caps", "golden", user], queryFn: () => q(api.caps.golden, { user: user as any }), enabled: !!user })
