import { useEffect, useState } from "react";
import { useCompletePasswordRecovery } from "@convex-dev/auth/methods/email-password/react";
import { api } from "@/lib/convex";
import { passwordMessage } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";
import { Redirect, router } from "../../router";
import Button from "../../ui/Button";
import { AuthCard, Message, PasswordField } from "../../ui/auth";
import { useCode } from "../../ui/useCode";
import { t } from "../../ui/i18n";

export default function ResetPassword() {
  const code = useCode();
  if (!code) return <Message title={t("This link is incomplete")}>{t("Open the whole link from the email we sent you.")}</Message>;
  return <Reset code={code} />;
}

function Reset({ code }: { code: string }) {
  const state = useCompletePasswordRecovery((api as any).auth, { emailCode: code });
  const { session } = useAuth() as any;
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (state.status === "complete") router.replace("/"); }, [state.status]);
  if (state.status === "loading") return <Message title={t("Checking the link…")} action={null} />;
  if (state.status === "complete") return <Message title={t("Signing you in…")} action={null} />;
  if (state.status === "error" && session) return <Redirect href="/" />;
  if (state.status === "error") {
    const e = state.userError.error;
    if (e === "MISSING_SECRET") return <Message title={t("Open this link in the browser you asked from")} action={t("Ask for a new link")} href="/forgot-password">{t("The reset link only works where you asked for it.")}</Message>;
    if (e === "INVALID_CHALLENGE") return <Message title={t("This link has expired")} action={t("Ask for a new link")} href="/forgot-password">{t("Reset links last 10 minutes and work once.")}</Message>;
    return <Message title={t("This isn't the latest link")} action={t("Ask for a new link")} href="/forgot-password">{t("Open the newest email we sent you.")}</Message>;
  }
  const submit = async () => {
    if (state.status !== "ready" || !password) return;
    setBusy(true); setError(null);
    const r: any = await state.completePasswordRecovery({ newPassword: password });
    setBusy(false);
    if (r.status === "complete") return;
    const u = r.userError;
    setError(u.error === "INVALID_CHALLENGE" || u.error === "INCORRECT_CODE" ? null : passwordMessage(u) ?? t("Something went wrong. Give it another go."));
  };
  return (
    <AuthCard title={t("Choose a new password")}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <PasswordField label={t("New password")} hint={t("At least 8 characters")} value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
        {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
        <Button type="submit" block loading={busy} disabled={!password}>{t("Save password")}</Button>
      </form>
    </AuthCard>
  );
}
