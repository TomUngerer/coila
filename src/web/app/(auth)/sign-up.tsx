import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, q } from "@/lib/convex";
import { supabase } from "@/lib/supabase";
import { isValidEmail, isValidPassword } from "@/helpers/formValidations";
import useStrings from "@/constants/strings";
import { Link, router, useLocalSearchParams } from "../../router";
import Button from "../../ui/Button";
import CodeStep from "../../ui/CodeStep";
import GoogleButton from "../../ui/GoogleButton";
import Icon from "../../ui/Icon";
import { HostPhoto } from "../../ui/Inviter";
import { useInviter } from "../../ui/useInviter";
import { TextField } from "../../ui/Field";
import ProfileFields from "../../ui/ProfileFields";
import { checkProfile, EMPTY_PROFILE, suggestUsername, toFirstError, type ProfileErrors, type ProfileInput } from "../../ui/profileInput";
import { AuthCard, PasswordField } from "../../ui/auth";
import { awaitCode, awaitedCode } from "../../ui/awaitingCode";
import { t } from "../../ui/i18n";

const isTaken = (username: string): Promise<boolean> => q(api.people.usernameTaken, { username });

/**
 * One thing at a time: who invited you (when someone did), you, your address, then the code it gets.
 * The step is in the address, so the phone's back gesture goes back one; what's been typed stays.
 */
export default function SignUp() {
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const { step } = useLocalSearchParams<{ step?: string }>();
  const host = useInviter();
  const [p, setP] = useState<ProfileInput>(EMPTY_PROFILE);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Each field says what's wrong with it, until it's changed.
  const [errors, setErrors] = useState<ProfileErrors & { email?: string; password?: string }>({});
  const fixed = (...keys: string[]) => setErrors((o) => ({ ...o, ...Object.fromEntries(keys.map((k) => [k, undefined])) }));
  const [sentTo, setSentTo] = useState(() => awaitedCode() ?? "");
  // A username made from the name, theirs to change: once they have, it's left alone.
  const [own, setOwn] = useState(false);
  const name = `${p.firstName.trim()}${p.lastName.trim()}`;
  useEffect(() => {
    if (own || !p.firstName.trim() || !p.lastName.trim()) return;
    let here = true;
    const id = setTimeout(() => suggestUsername(name, isTaken).then((username) => { if (here && username) { fixed("username"); setP((o) => ({ ...o, username })); } }, () => { /* no signal: they type their own */ }), 350);
    return () => { here = false; clearTimeout(id); };
  }, [name, own]);

  const go = (to: string) => { setError(""); router.push(`/sign-up?step=${to}`); scrollTo(0, 0); };
  const toEmail = async () => {
    const bad = checkProfile(p);
    setErrors(bad);
    if (Object.keys(bad).length) return void toFirstError();
    setBusy(true); setError("");
    try {
      if (await isTaken(p.username.trim())) { setErrors({ username: "That username is taken. Try another one." }); return void toFirstError(); }
      go("email");
    } catch {
      setError(t("Something went wrong. Give it another go."));
    } finally {
      setBusy(false);
    }
  };
  const send = async (): Promise<string | null> => {
    const { error: authError } = await supabase.auth.signUp({ email, password, options: { data: {
      dob: p.dob, f_name: p.firstName.trim(), l_name: p.lastName.trim(), username: p.username.trim(), city: "mrs", // the only city for now
      language: (queryClient.getQueryData(["selected", "language"]) as string) || "fr",
    } } });
    if (!authError) awaitCode(email.trim());
    return authError?.message ?? null;
  };
  const submit = async () => {
    setError("");
    const e = isValidEmail(email.trim(), []), pw = isValidPassword(password);
    const bad = { ...(e.isValid ? {} : { email: e.message }), ...(pw.isValid ? {} : { password: pw.message }) };
    setErrors(bad);
    if (Object.keys(bad).length) return void toFirstError();
    setBusy(true);
    try {
      const wrong = await send();
      wrong ? setError(wrong) : setSentTo(email.trim());
    } catch {
      setError(t("Something went wrong. Give it another go."));
    } finally {
      setBusy(false);
    }
  };

  const signIn = <nav className="auth-links"><Link href="/sign-in" className="link">{t("Already have an account?")} {getString("auth.sign_in_link")}</Link></nav>;
  const notice = error ? <p className="notice notice--error" role="alert">{error}</p> : null;
  const back = <nav className="auth-links"><button type="button" className="link" onClick={() => router.back()}>{t("Back")}</button></nav>;

  if (sentTo) return <CodeStep email={sentTo} resend={password ? send : undefined} restart={() => { awaitCode(null); setSentTo(""); if (!password) router.replace("/sign-up"); }} />;

  // After a refresh nothing's been typed any more: back to where it's asked.
  if (step === "email" && p.username) return (
    <AuthCard title={t("Last thing: your email")} sub={t("We'll send you a code to confirm it.")}>
      <form className="stack" onSubmit={(ev) => { ev.preventDefault(); submit(); }} noValidate>
        <TextField label={getString("auth.sign_up.email_label")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoFocus error={errors.email && t(errors.email)} value={email} onChange={(ev) => { fixed("email"); setEmail(ev.target.value); }} placeholder={getString("auth.sign_up.email_placeholder")} required />
        <PasswordField label={getString("auth.sign_up.password_label")} hint={getString("auth.sign_up.password_instructions")} error={errors.password && t(errors.password)} value={password} onChange={(x) => { fixed("password"); setPassword(x); }} autoComplete="new-password" />
        {notice}
        {/* In a new tab, so what's been typed stays. */}
        <p className="center small muted">{t("By creating an account you accept the")} <a className="link" href="/settings/terms-and-conditions" target="_blank">{t("terms and conditions")}</a>{t(". The")} <a className="link" href="/settings/privacy-policy" target="_blank">{t("privacy policy")}</a> {t("says what Coilà does with your data.")}</p>
        <Button type="submit" block loading={busy}>{getString("auth.sign_up.button")}</Button>
      </form>
      {back}
    </AuthCard>
  );

  if (host && !step) return (
    <AuthCard photo={<HostPhoto host={host} size={112} />} from={host.ready ? t("%{who} invites you to Coilà", { who: host.name }) : "\u00a0"} title={t("What are you up to?\nComing for a coffee?")} sub={t("Coilà shows you which friends are out for coffee in Marseille, and where to join them.")}>
      <p className="invite-terms"><Icon name="user-plus" size={18} /> <span>{host.code
        ? t("When you sign up, you and %{who} become friends: you'll each see where the other goes for coffee.", { who: host.name })
        : t("When you sign up, you ask %{who} to be friends. Friends see where each other goes for coffee.", { who: host.name })}</span></p>
      <GoogleButton />
      <Button block onClick={() => go("you")}>{t("Continue with my email")}</Button>
      {signIn}
    </AuthCard>
  );

  return (
    <AuthCard title={host ? t("And you are?") : getString("auth.sign_up.title")} sub={host ? undefined : getString("auth.sign_up.subtitle")}>
      {host ? null : <GoogleButton />}
      <form className="stack" onSubmit={(ev) => { ev.preventDefault(); toEmail(); }} noValidate>
        <ProfileFields value={p} errors={errors} onChange={(x) => { fixed(...Object.keys(x)); if ("username" in x) setOwn(!!x.username); setP((o) => ({ ...o, ...x })); }} />
        {notice}
        <Button type="submit" block loading={busy}>{t("Next")}</Button>
      </form>
      {host ? back : signIn}
    </AuthCard>
  );
}
