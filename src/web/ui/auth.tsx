/** Shared pieces of the signed-out screens. */
import useStrings from "@/constants/strings";
import { EXACT } from "./exact";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LANGUAGES } from "@/constants/Data";
import { router } from "../router";
import Button from "./Button";
import { TextField } from "./Field";
import Flag from "./Flag";
import { Cup } from "./drink/Cup";
import { t } from "./i18n";

/** `from`: who it's from, above the title; the tab is then named after it. */
export function AuthCard({ title, sub, children, hero, photo, from }: { title: string; sub?: ReactNode; children: ReactNode; hero?: boolean; photo?: ReactNode; from?: string }) {
  // The tab's title: in the page's HTML it's in English. Signing in has a greeting for a heading, so it's named here.
  const { getString } = useStrings();
  const tab = hero ? getString("auth.login.title") : from ?? title;
  useEffect(() => { document.title = `${tab} · Coilà`; }, [tab]);
  return (
    <div className="auth">
      <div className="auth-card">
        {hero ? <span className="auth-hero"><Cup n={3} size={88} steam /></span> : null}
        {photo ? <span className="auth-photo">{photo}</span> : null}
        {from ? <p className="auth-from">{from}</p> : null}
        <h1 className="auth-title">{title}</h1>
        {sub ? <p className="auth-sub">{sub}</p> : null}
        {children}
      </div>
    </div>
  );
}

export function PasswordField({ label, value, onChange, autoComplete, hint, error, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string; error?: string; autoFocus?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <TextField label={label} hint={hint} error={error} type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} {...EXACT} required
      action={<button type="button" className="field-action" onClick={() => setShown((s) => !s)} aria-pressed={shown}>{shown ? t("Hide") : t("Show")}</button>} />
  );
}

/** EN / FR switch, kept in ["selected", "language"] like the APK. */
export function LanguageSwitch() {
  const queryClient = useQueryClient();
  const [lang, setLang] = useState<string>(() => (queryClient.getQueryData(["selected", "language"]) as string) || "fr");
  useEffect(() => { queryClient.setQueryData(["selected", "language"], lang); }, [lang]);
  return (
    <div className="lang-switch" role="group" aria-label={t("Language")}>
      {LANGUAGES.map((l) => <button key={l.value} type="button" aria-pressed={lang === l.value} onClick={() => setLang(l.value)}><Flag of={l.value} /> {l.value.toUpperCase()}</button>)}
    </div>
  );
}

export function Message({ title, children, action = t("Go to sign in"), href = "/sign-in" }: { title: string; children?: ReactNode; action?: string | null; href?: string }) {
  return (
    <AuthCard title={title} sub={children}>
      {action ? <Button block onClick={() => router.replace(href)}>{action}</Button> : <div className="spinner" aria-hidden="true" />}
    </AuthCard>
  );
}
