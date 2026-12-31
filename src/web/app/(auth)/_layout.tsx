import { Wordmark } from "../../ui/Logo";
import { useAuth } from "@/providers/AuthProvider";
import { Redirect, Slot } from "../../router";
import { LanguageSwitch } from "../../ui/auth";
import { UNFINISHED, VERSION } from "../../ui/appVersion";
import { t } from "../../ui/i18n";

export default function AuthLayout() {
  const { session } = useAuth() as any;
  if (session) return <Redirect href="/" />;
  return (
    <div className="auth-shell">
      <header className="auth-top"><a href="/sign-in" className="auth-brand"><Wordmark height={26} /></a><LanguageSwitch /></header>
      <main><Slot /></main>
      {UNFINISHED ? <p className="auth-wip">{t("Version %{v}: still a work in progress, so expect a few bugs.", { v: VERSION })}</p> : null}
      <footer className="auth-by">{t("an app by")} <a href="https://tomungerer.com" target="_blank" rel="noopener">Tom Ungerer</a></footer>
    </div>
  );
}
