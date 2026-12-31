import { useState } from "react";
import { api, m } from "@/lib/convex";
import { router } from "../router";
import { AuthCard } from "./auth";
import { awaitCode } from "./awaitingCode";
import Button from "./Button";
import { EXACT } from "./exact";
import { friendlyError } from "./errors";
import { TextField } from "./Field";
import { t } from "./i18n";
import { toast } from "./toast";

/** The six digits from the sign-up email. `resend`: sends another; left out when the page was reloaded, as it needs the password. */
export default function CodeStep({ email, resend, restart }: { email: string; resend?: () => Promise<string | null>; restart: () => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const check = async (digits: string) => {
    if (digits.length < 6 || busy) return;
    setBusy(true); setError("");
    try {
      const { code, left } = await m(api.emailCodes.redeem, { email, digits });
      if (code) { awaitCode(null); return router.replace(`/auth/verify-email?code=${encodeURIComponent(code)}`); }
      setError(left ? t("That's not the right code. Check the newest email.") : t("This code no longer works. Ask for a new one."));
    } catch (e) {
      setError(friendlyError(e as Error, t("Couldn't check it. Try again.")));
    }
    setBusy(false);
  };
  const again = async () => {
    if (!resend) return;
    setSending(true); setError("");
    const wrong = await resend();
    setSending(false);
    setTyped("");
    wrong ? setError(wrong) : toast(t("New code sent"), "success");
  };
  return (
    <AuthCard title={t("Type your code")} sub={<>{t("We've sent it to")} <strong>{email}</strong>.</>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); check(typed); }} noValidate>
        <TextField label={t("6-digit code")} className="code-field" type="text" inputMode="numeric" autoComplete="one-time-code" {...EXACT} autoFocus value={typed} error={error || undefined} hint={t("Nothing yet? Have a look in your spam.")}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 6); setTyped(d); setError(""); if (d.length === 6 && d !== typed) check(d); }} />
        <Button type="submit" block loading={busy} disabled={typed.length < 6}>{t("Confirm")}</Button>
        {resend ? <Button variant="light" block loading={sending} onClick={again}>{t("Send a new code")}</Button> : null}
      </form>
      <nav className="auth-links"><button type="button" className="link" onClick={restart}>{t(resend ? "Change the address" : "Start again")}</button></nav>
    </AuthCard>
  );
}
