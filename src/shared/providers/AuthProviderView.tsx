/**
 * Who is signed in, from Convex Auth. Same context as the Android app's
 * Supabase provider ({ loading, session, userId, username }).
 *
 * The auth hooks also register their functions in lib/supabase.ts, so the
 * original sign-in screens keep calling `supabase.auth.*`.
 *
 * Only the component lives here (so Fast Refresh can hot-swap it); the hooks
 * are in authContext.ts. Import both from "@/providers/AuthProvider".
 */
import { awaitCode } from "../../web/ui/awaitingCode"
import { useAuthActions } from "@convex-dev/auth/react"
import {
	useSignInWithEmailPassword,
	useSignUpWithEmailPassword,
	useStartPasswordRecovery,
} from "@convex-dev/auth/methods/email-password/react"
import { useSendEmailMagicLink } from "@convex-dev/auth/methods/email-magic-link/react"
import { useQueryClient } from "@tanstack/react-query"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { router } from "../../web/router"
import { type PropsWithChildren, useEffect, useRef } from "react"
import { api } from "@/lib/convex"
import Splash from "../../web/ui/Splash"
import CompleteProfile from "../../web/ui/CompleteProfile"
import { authFns, clearPendingProfile, loadPendingProfile } from "@/lib/supabase"
import { releaseCalls } from "@/lib/gate"
import { leaveAlerts } from "../../web/ui/pushOn"
import { clearSaved, rememberSession, savedSession } from "../../web/offline/saved"
import { clearPending } from "../../web/ui/pendingDrinks"
import { AuthContext, type AuthContextValue as ContextProps } from "./authContext"

/** What "One last step" links to: it opens before there's a profile. */
const LEGAL = /^\/settings\/(terms-and-conditions|privacy-policy)\/?$/

export default function AuthProvider({ children }: PropsWithChildren) {
	const queryClient = useQueryClient()
	const { isLoading, isAuthenticated } = useConvexAuth()
	const me = useQuery(api.people.me, isAuthenticated ? {} : "skip")
	const updateMe = useMutation(api.people.updateMe)

	// Register the auth functions for the original screens.
	const { signOut } = useAuthActions()
	const { signIn } = useSignInWithEmailPassword(api.auth)
	const { signUp } = useSignUpWithEmailPassword(api.auth)
	const { signUp: signUpEn } = useSignUpWithEmailPassword({ signUpWithEmailPassword: api.auth.signUpWithEmailPasswordEn })
	const { startPasswordRecovery } = useStartPasswordRecovery(api.auth)
	const { sendMagicLink } = useSendEmailMagicLink(api.auth)
	const { sendMagicLink: sendMagicLinkEn } = useSendEmailMagicLink({ sendEmailMagicLink: api.auth.sendEmailMagicLinkEn })
	// In English on the screen, so in the email.
	const en = () => queryClient.getQueryData(["selected", "language"]) === "en"
	authFns.signIn = signIn
	authFns.signUp = (p: Parameters<typeof signUp>[0]) => (en() ? signUpEn : signUp)(p)
	authFns.startPasswordRecovery = startPasswordRecovery
	authFns.sendMagicLink = (p: Parameters<typeof sendMagicLink>[0]) => (en() ? sendMagicLinkEn : sendMagicLink)(p)
	authFns.signOut = async () => {
		await leaveAlerts()
		await signOut()
		clearSaved()
		clearPending()
		awaitCode(null)
		queryClient.removeQueries()
		router.replace("/sign-in")
	}

	// A new account gets the profile typed on the sign-up form once its
	// email link signs it in (in this browser).
	const saving = useRef(false)
	useEffect(() => {
		if (!me || !me.needsProfile || saving.current) return
		const pending = loadPendingProfile()
		if (!pending) return
		saving.current = true
		updateMe({ updates: pending as any })
			.then(() => clearPendingProfile())
			.catch(() => {})
			.finally(() => (saving.current = false))
	}, [me])

	// Signed out elsewhere (or the session ended): drop cached data.
	const wasIn = useRef(false)
	useEffect(() => {
		if (isAuthenticated) wasIn.current = true
		else if (wasIn.current && !isLoading) {
			wasIn.current = false
			clearSaved()
			queryClient.removeQueries()
		}
	}, [isAuthenticated, isLoading])

	const loading = isLoading || (isAuthenticated && me === undefined)
	const ready = isAuthenticated && !!me && !me.needsProfile
	// Until the server answers (or for as long as there's no signal), the session this phone remembers.
	const saved = loading ? savedSession() : null

	// The server has answered: calls held since the page opened can go. Someone else's copies, or a session
	// that ended meanwhile, are dropped first.
	const liveId = ready ? me!.user_id : null
	const liveName = ready ? me!.username : null
	useEffect(() => {
		if (loading) return
		const before = savedSession()
		if (!isAuthenticated || (liveId && before && before.userId !== liveId)) {
			clearSaved()
			queryClient.removeQueries({ predicate: (query) => !["selected", "draft"].includes(String(query.queryKey[0])) })
		}
		if (liveId) rememberSession({ userId: liveId, username: liveName ?? null })
		releaseCalls()
	}, [loading, isAuthenticated, liveId, liveName])
	const contextValue: ContextProps = {
		loading: loading && !saved,
		session: ready ? { user: { id: me!.user_id } } : saved ? { user: { id: saved.userId } } : null,
		userId: ready ? me!.user_id : (saved?.userId ?? null),
		username: ready ? me!.username : (saved?.username ?? null),
	}
	// Wait for the session before showing any screen, so a refresh on a deep
	// link doesn't bounce through sign-in.
	return (
		<AuthContext.Provider value={contextValue}>
			{(loading && !saved) || (isAuthenticated && me?.needsProfile && loadPendingProfile()) ? (
				<Splash />
			) : isAuthenticated && me?.needsProfile && !LEGAL.test(location.pathname) ? (
				<CompleteProfile />
			) : (
				children
			)}
		</AuthContext.Provider>
	)
}
