import { useEffect } from "react";
import { useCompleteSignUpWithEmailPassword } from "@convex-dev/auth/methods/email-password/react";
import { api } from "@/lib/convex";
import { useAuth } from "@/providers/AuthProvider";
import { Redirect, router } from "../../router";
import { Message } from "../../ui/auth";
import { awaitCode } from "../../ui/awaitingCode";
import { useCode } from "../../ui/useCode";
import { t } from "../../ui/i18n";

export default function VerifyEmail() {
  const code = useCode();
  if (!code) return <Message title={t("This link is incomplete")}>{t("Open the whole link from the email we sent you.")}</Message>;
  return <Verify code={code} />;
}

function Verify({ code }: { code: string }) {
  const state = useCompleteSignUpWithEmailPassword((api as any).auth, { emailCode: code });
  const { session } = useAuth() as any;
  useEffect(() => { if (state.status === "complete") { awaitCode(null); router.replace("/"); } }, [state.status]);
  if (state.status === "error" && session) return <Redirect href="/" />;
  if (state.status !== "error") return <Message title={t("Confirming your email…")} action={null} />;
  switch (state.userError.error) {
    case "MISSING_SECRET": return <Message title={t("Go back to where you signed up")}>{t("This button only works there. Type the 6-digit code from the same email instead. Already done? Sign in.")}</Message>;
    case "INVALID_CHALLENGE": return <Message title={t("This link has expired")} action={t("Sign up again")} href="/sign-up">{t("It was already used, or it's too old.")}</Message>;
    default: return <Message title={t("This link didn't work")}>{t("Open the newest email we sent you, or sign up again.")}</Message>;
  }
}
