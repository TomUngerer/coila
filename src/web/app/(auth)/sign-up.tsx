import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, q } from "@/lib/convex";
import { supabase } from "@/lib/supabase";
import { isValidEmail, isValidPassword } from "@/helpers/formValidations";
import useStrings from "@/constants/strings";
import { Link } from "../../router";
import Button from "../../ui/Button";
import GoogleButton from "../../ui/GoogleButton";
import { TextField } from "../../ui/Field";
import ProfileFields from "../../ui/ProfileFields";
import { checkProfile, EMPTY_PROFILE, toFirstError, type ProfileErrors, type ProfileInput } from "../../ui/profileInput";
import { AuthCard, PasswordField } from "../../ui/auth";
import { invitedBy } from "../../ui/invited";
import { t } from "../../ui/i18n";

export default function SignUp() {
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const [p, setP] = useState<ProfileInput>(EMPTY_PROFILE);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Each field says what's wrong with it, until it's changed.
  const [errors, setErrors] = useState<ProfileErrors & { email?: string; password?: string }>({});
  const fixed = (...keys: string[]) => setErrors((o) => ({ ...o, ...Object.fromEntries(keys.map((k) => [k, undefined])) }));
  const [sentTo, setSentTo] = useState("");
  const [inviter] = useState(invitedBy);
  const submit = async () => {
    setError("");
    const e = isValidEmail(email.trim(), []), pw = isValidPassword(password);
    const bad = { ...checkProfile(p), ...(e.isValid ? {} : { email: e.message }), ...(pw.isValid ? {} : { password: pw.message }) };
    setErrors(bad);
    if (Object.keys(bad).length) return void toFirstError();
    setBusy(true);
    try {
      if (await q((api as any).people.usernameTaken, { username: p.username.trim() })) { setErrors({ username: "That username is taken. Try another one." }); return void toFirstError(); }
      const { error: authError } = await supabase.auth.signUp({ email, password, options: { data: {
        dob: p.dob, f_name: p.firstName.trim(), l_name: p.lastName.trim(), username: p.username.trim(), city: "mrs", // the only city for now
        language: (queryClient.getQueryData(["selected", "language"]) as string) || "fr",
      } } });
      authError ? setError(authError.message) : setSentTo(email.trim());
    } finally {
      setBusy(false);
    }
  };
  if (sentTo) return (
    <AuthCard title={t("Check your email")} sub={<>{t("We sent a link to")} <strong>{sentTo}</strong>{t(". Open it in this browser to confirm your address and start.")}</>}>
      <nav className="auth-links"><Link href="/sign-in" className="link">{getString("auth.sign_in_link")}</Link></nav>
    </AuthCard>
  );
  return (
    <AuthCard title={getString("auth.sign_up.title")} sub={inviter ? <><strong>@{inviter}</strong> {t("invites you to Coilà.")} {getString("auth.login.welcome_sub")}</> : getString("auth.sign_up.subtitle")}>
      <GoogleButton />
      <form className="stack" onSubmit={(ev) => { ev.preventDefault(); submit(); }} noValidate>
        <ProfileFields value={p} errors={errors} onChange={(x) => { fixed(...Object.keys(x)); setP((o) => ({ ...o, ...x })); }} />
        <TextField label={getString("auth.sign_up.email_label")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" error={errors.email && t(errors.email)} value={email} onChange={(ev) => { fixed("email"); setEmail(ev.target.value); }} placeholder={getString("auth.sign_up.email_placeholder")} required />
        <PasswordField label={getString("auth.sign_up.password_label")} hint={getString("auth.sign_up.password_instructions")} error={errors.password && t(errors.password)} value={password} onChange={(x) => { fixed("password"); setPassword(x); }} autoComplete="new-password" />
        {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
        {/* In a new tab, so what's been typed stays. */}
        <p className="center small muted">{t("By creating an account you accept the")} <a className="link" href="/settings/terms-and-conditions" target="_blank">{t("terms and conditions")}</a>{t(". The")} <a className="link" href="/settings/privacy-policy" target="_blank">{t("privacy policy")}</a> {t("says what Coilà does with your data.")}</p>
        <Button type="submit" block loading={busy}>{getString("auth.sign_up.button")}</Button>
      </form>
      <nav className="auth-links"><Link href="/sign-in" className="link">{t("Already have an account?")} {getString("auth.sign_in_link")}</Link></nav>
    </AuthCard>
  );
}
