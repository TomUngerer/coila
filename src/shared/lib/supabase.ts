/**
 * The Android app's sign-in screens call `supabase.auth.*`. This keeps
 * that surface, backed by Convex Auth (functions registered by
 * AuthProvider). Email flows use links rather than codes.
 */
import { t } from "../../web/ui/i18n"

type Result = { error: { message: string } | null; data?: any }

export const authFns: Record<string, any> = {}

const PENDING = "coila:pendingProfile"
export function savePendingProfile(p: Record<string, unknown>) {
	localStorage.setItem(PENDING, JSON.stringify(p))
}
export function loadPendingProfile(): Record<string, unknown> | null {
	try {
		const raw = localStorage.getItem(PENDING)
		return raw ? JSON.parse(raw) : null
	} catch {
		return null
	}
}
export function clearPendingProfile() {
	localStorage.removeItem(PENDING)
}

function retry(ms?: number) {
	const s = Math.ceil((ms ?? 60000) / 1000)
	return s > 90 ? t("Too many tries. Try again in %{n} minutes.", { n: Math.ceil(s / 60) }) : t("Too many tries. Try again in %{n} seconds.", { n: s })
}

export function passwordMessage(e: any): string | null {
	switch (e?.error) {
		case "PASSWORD_TOO_SHORT":
			return t("Passwords are at least %{n} characters.", { n: e.minimumLength })
		case "PASSWORD_TOO_LONG":
			return t("Passwords are at most %{n} characters.", { n: e.maximumLength })
		case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
			return t("Passwords can't start or end with a space.")
		case "PASSWORD_TOO_COMMON":
			return t("That password is too common. Choose another one.")
		case "RATE_LIMITED":
			return retry(e.retryAfterMs)
		case "INVALID_EMAIL":
			return t("That email address doesn't look valid.")
	}
	return null
}

const fail = (message: string): Result => ({ error: { message } })
const ok = (data?: any): Result => ({ error: null, data })

export const supabase = {
	auth: {
		async signInWithPassword({ email, password }: { email: string; password: string }): Promise<Result> {
			const r = await authFns.signIn({ email: email.trim(), password })
			if (r.status === "complete") return ok()
			const e = r.userError
			if (e.error === "USER_NOT_FOUND") return fail(t("No account uses that email. If you just signed up, type the code we emailed you first."))
			if (e.error === "INVALID_CREDENTIALS") return fail(t("Incorrect email or password."))
			return fail(passwordMessage(e) ?? t("Something went wrong. Give it another go."))
		},
		async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown> } }): Promise<Result> {
			if (options?.data) savePendingProfile(options.data)
			const r = await authFns.signUp({ email: email.trim(), password })
			if (r.success) return ok({ session: null, user: null })
			const e = r.userError
			if (e.error === "EMAIL_TAKEN") return fail(t("An account already uses that email. Sign in instead."))
			return fail(passwordMessage(e) ?? t("Something went wrong. Give it another go."))
		},
		async resetPasswordForEmail(email: string): Promise<Result> {
			const r = await authFns.startPasswordRecovery({ email: email.trim() })
			if (r.success) return ok({ sentTo: r.sentTo })
			if (r.userError.error === "EMAIL_NOT_FOUND") return fail(t("No account uses that email."))
			return fail(passwordMessage(r.userError) ?? t("Something went wrong. Give it another go."))
		},
		async signInWithOtp({ email }: { email: string }): Promise<Result> {
			const r = await authFns.sendMagicLink({ email: email.trim() })
			if (r.success) return ok()
			return fail(passwordMessage(r.userError) ?? t("Something went wrong. Give it another go."))
		},
		async signOut(): Promise<Result> {
			await authFns.signOut?.()
			return ok()
		},
		async updateUser(_: { password?: string }): Promise<Result> {
			return fail(t("To change your password, use “Forgot password” on the sign-in screen: we'll email you a link."))
		},
		startAutoRefresh() {},
		stopAutoRefresh() {},
	},
}
