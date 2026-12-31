import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { isValidEmail } from "@/helpers/formValidations";
import useStrings from "@/constants/strings";
import { Link } from "../../router";
import Button from "../../ui/Button";
import GoogleButton from "../../ui/GoogleButton";
import { TextField } from "../../ui/Field";
import { InviterLine } from "../../ui/Inviter";
import { AuthCard, PasswordField } from "../../ui/auth";
import { t } from "../../ui/i18n";

export default function SignIn() {
  const { getString } = useStrings();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const submit = async () => {
    setError(""); setSent("");
    const v = isValidEmail(email.trim(), []);
    if (!v.isValid) return setError(t(v.message));
    if (!password) return setError(getString("auth.login.password_error"));
    setBusy(true);
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (authError) setError(authError.message);
  };
  const magic = async () => {
    setError(""); setSent("");
    const v = isValidEmail(email.trim(), []);
    if (!v.isValid) return setError(t("Enter your email first, and we'll send you a sign-in link."));
    setLinkBusy(true);
    const { error: authError } = await supabase.auth.signInWithOtp({ email });
    setLinkBusy(false);
    authError ? setError(authError.message) : setSent(t("We sent a sign-in link to %{email}. It works for 10 minutes.", { email: email.trim() }));
  };
  return (
    <AuthCard hero title={getString("auth.login.welcome")} sub={getString("auth.login.welcome_sub")}>
      <InviterLine />
      {/* First: someone new shouldn't have to scroll to find the way in. */}
      <nav className="auth-links auth-links--new"><Link href="/sign-up" className="link">{getString("auth.sign_up_link")}</Link></nav>
      <GoogleButton />
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <TextField label={getString("auth.login.email_label")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={getString("auth.login.email_placeholder")} required />
        <PasswordField label={getString("auth.login.password_label")} value={password} onChange={setPassword} autoComplete="current-password" />
        {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
        {sent ? <p className="notice" role="status">{sent}</p> : null}
        <Button type="submit" block loading={busy}>{getString("auth.login.button")}</Button>
        <Button variant="light" block loading={linkBusy} onClick={magic}>{t("Email me a sign-in link")}</Button>
      </form>
      <nav className="auth-links">
        <Link href="/forgot-password" className="link">{getString("auth.forgot_password_link")}</Link>
      </nav>
    </AuthCard>
  );
}
