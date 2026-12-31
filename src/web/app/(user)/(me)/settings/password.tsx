import { EXACT } from "../../../../ui/exact";
import { useState } from "react";
import { api, m } from "@/lib/convex";
import { passwordMessage } from "@/lib/supabase";
import { router } from "../../../../router";
import FormFoot from "../../../../ui/FormFoot";
import { TextField } from "../../../../ui/Field";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";

/** Change your password while signed in. */
export default function UpdatePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const r: any = await m((api as any).auth.changePassword, { currentPassword: current, newPassword: next });
      if (r?.success) { toast(t("Password changed")); router.back(); return; }
      const e = r?.userError;
      setError(e?.error === "INVALID_CREDENTIALS" ? t("Your current password isn't right.") : passwordMessage(e) ?? t("Couldn't change the password. Try again."));
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't change the password. Try again.")));
    } finally {
      setBusy(false);
    }
  };
  const toggle = <button type="button" className="icon-btn" aria-label={show ? t("Hide passwords") : t("Show passwords")} onClick={() => setShow((s) => !s)}><i className={`fa-solid fa-${show ? "eye-slash" : "eye"}`} aria-hidden="true" /></button>;
  return (
    <form className="page form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <TextField label={t("Current password")} type={show ? "text" : "password"} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} {...EXACT} required action={toggle} />
      <TextField label={t("New password")} type={show ? "text" : "password"} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} {...EXACT} required />
      <p className="field-hint center">{t("Forgot it? Sign out and use “Forgot password” on the sign-in screen.")}</p>
      <FormFoot error={error} label={t("Change password")} busy={busy} />
    </form>
  );
}
