import { EXACT } from "./exact";
import { useState } from "react";
import { useMe } from "@/api/me";
import { api, m } from "@/lib/convex";
import { passwordMessage, supabase } from "@/lib/supabase";
import { useOnline } from "../offline/online";
import { PasswordField } from "./auth";
import Button from "./Button";
import { TextField } from "./Field";
import { friendlyError } from "./errors";
import { t } from "./i18n";
import { MenuGroup, MenuRow } from "./Menu";
import Sheet from "./Sheet";

/** "Delete my account": says what goes, asks for the password (the username, for someone who has none), then signs out. */
export default function DeleteAccount() {
  const online = useOnline();
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [noPassword, setNoPassword] = useState(false); // they came by an emailed link: the server says so
  const byName = noPassword || !!me?.googleOnly;
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { if (busy) return; setOpen(false); setPassword(""); setName(""); setError(""); };
  const submit = async () => {
    setError("");
    if (byName ? name.trim().toLowerCase() !== me?.username : !password) return setError(byName ? t("Type your username exactly.") : t("Enter your password."));
    setBusy(true);
    try {
      const r = await m(api.account.deleteAccount, byName ? { username: name } : { password });
      if (r.success) {
        // The account's gone whatever happens here: this only clears the phone.
        await supabase.auth.signOut().catch(() => {});
        location.assign("/sign-in");
        return;
      }
      if (r.userError.error === "NEEDS_USERNAME") { setNoPassword(true); setBusy(false); return; }
      setError(r.userError.error === "RATE_LIMITED" ? passwordMessage(r.userError) ?? "" : t("That password isn't right."));
    } catch (e) {
      setError(friendlyError(e, t("Couldn't delete your account. Try again.")));
    }
    setBusy(false);
  };
  return (
    <>
      <MenuGroup>
        <MenuRow onClick={() => setOpen(true)} icon="trash" label={t("Delete my account")} tone="danger" />
      </MenuGroup>
      <Sheet open={open} onClose={close} title={t("Delete your account?")}>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <p>{t("Your profile, photo, visits, coffees and friends will be permanently deleted. Places and coffees you added will stay, without your name.")}</p>
          {byName ? <TextField label={t("Type your username to confirm: %{name}", { name: me?.username ?? "" })} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" {...EXACT} />
            : <PasswordField label={t("Your password")} value={password} onChange={setPassword} autoComplete="current-password" />}
          {!online ? <p className="bold">{t("You need a connection to delete your account.")}</p> : null}
          {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
          <div className="btn-row">
            <Button type="button" variant="light" press={close}>{t("Cancel")}</Button>
            <Button type="submit" variant="danger" loading={busy} disabled={!online}>{t("Delete")}</Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
