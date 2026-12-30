/**
 * The auth context and its hooks, apart from the provider component
 * (AuthProviderView.tsx). When the component file also exported the hooks,
 * Fast Refresh re-ran it on every edit and createContext() made a new
 * context: screens re-imported after the update read the new one while the
 * mounted provider still filled the old one, and useAuth threw "must be used
 * within an AuthProvider". Import from "@/providers/AuthProvider".
 */
import { createContext, useContext } from "react"

export type AuthContextValue = {
	loading: boolean
	session: { user: { id: string } } | null
	userId: string | null
	username: string | null
}

/** Kept on globalThis so a second dev copy of this module (after a hot update) still shares it. */
const g = globalThis as typeof globalThis & { __coilaAuthContext?: ReturnType<typeof createContext<AuthContextValue | undefined>> }
export const AuthContext = (g.__coilaAuthContext ??= createContext<AuthContextValue | undefined>(undefined))

export const useAuth = () => {
	const context = useContext(AuthContext)
	if (context === undefined) {
		throw new Error("useAuth must be used within an AuthProvider")
	}
	return context
}
