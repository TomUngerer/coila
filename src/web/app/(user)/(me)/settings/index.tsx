import { VERSION } from "../../../../ui/appVersion";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useIsAdmin, useMe, useUpdateMe } from "@/api/me";
import { useEditors, useStopped, useToReviewCount } from "@/api/edits";
import { ACCOUNT_LANGUAGES } from "@/constants/Data";
import { MenuGroup, MenuRow, MenuSwitch } from "../../../../ui/Menu";
import { getTheme } from "../../../../ui/theme";
import { toast } from "../../../../ui/toast";
import Button from "../../../../ui/Button";
import InstallRow from "../../../../ui/InstallRow";
import Sheet from "../../../../ui/Sheet";
import { t } from "../../../../ui/i18n";
import { usePendingDrinks } from "../../../../ui/pendingDrinks";
import { useOnline } from "../../../../offline/online";

export default function Settings() {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: me } = useMe();
  const update = useUpdateMe();
  const { data: isAdmin } = useIsAdmin();
  const { data: toReview } = useToReviewCount();
  const { data: stopped = [] } = useStopped(!!isAdmin);
  const { data: editors = [] } = useEditors(!!isAdmin);
  const asked = editors.filter((u) => u.asked).length;
  const online = useOnline();
  const waiting = usePendingDrinks().length;
  // What Preferences holds, at a glance: "System · English".
  const theme = getTheme();
  const lang = ACCOUNT_LANGUAGES.find((l) => l.value === ((me as any)?.language || "en"))?.label;
  const prefs = [t(theme === "light" ? "Light" : theme === "dark" ? "Dark" : "System"), lang].filter(Boolean).join(" · ");
  const signOut = async () => {
    setBusy(true);
    await supabase.auth.signOut();
    location.assign("/sign-in");
  };
  return (
    <div className="page stack menu-page slab">
      <MenuGroup title={t("Account")}>
        <MenuRow href="/settings/profile" icon="user" label={t("My profile")} value={me?.username ? `@${me.username}` : undefined} />
        <MenuRow href="/settings/account" icon="gear" label={t("My account")} />
        {me?.googleOnly ? null : <MenuRow href="/settings/password" icon="key" label={t("Change password")} />}
      </MenuGroup>
      <MenuGroup title={t("Privacy")} note={t("Go invisible. Your visits are hidden from everyone, including past ones. Your name is also removed from your friends' visits. Your likes stay visible.")}>
        <MenuSwitch icon="ninja" label={t("Ninja mode")} checked={update.isPending ? !!update.variables?.updates.ninja : !!me?.ninja} onChange={(ninja) => update.mutate({ updates: { ninja } }, { onSuccess: () => toast(t(ninja ? "Ninja mode on" : "Ninja mode off")) })} />
      </MenuGroup>
      <MenuGroup title={t("App")}>
        <MenuRow href="/settings/preferences" icon="sliders" label={t("Preferences")} value={prefs} />
        <MenuRow href="/settings/notifications" icon="bell" label={t("Notifications")} />
        <MenuRow href="/groups" icon="users" label={t("Friend groups")} />
        <InstallRow />
      </MenuGroup>
      {isAdmin ? (
        <MenuGroup title={t("Admin")}>
          <MenuRow href="/settings/review" icon="pen" label={t("To review")} value={toReview || undefined} />
          <MenuRow href="/settings/editors" icon="medal" label={t("Coilà beans")} value={asked ? t("%{n} to decide", { n: asked }) : editors.length || undefined} />
          {stopped.length ? <MenuRow href="/settings/stopped" icon="user-slash" label={t("Stopped edits")} value={stopped.length} /> : null}
        </MenuGroup>
      ) : null}
      <MenuGroup title={t("About")}>
        <MenuRow href="/welcome" icon="circle-question" label={t("How Coilà works")} />
        <MenuRow href="/settings/privacy-policy" icon="shield-halved" label={t("Privacy policy")} />
        <MenuRow href="/settings/terms-and-conditions" icon="file-lines" label={t("Terms and conditions")} />
      </MenuGroup>
      <MenuGroup>
        <MenuRow onClick={() => setConfirm(true)} icon="arrow-right-from-bracket" label={t("Sign out")} tone="danger" />
      </MenuGroup>
      <p className="center small muted">Coilà · Marseille · v{VERSION}<br /><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{t("Maps © OpenStreetMap contributors")}</a><br />{t("an app by")} <a href="https://tomungerer.com" target="_blank" rel="noopener">Tom Ungerer</a></p>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={t("Sign out?")}>
        <p>{t(me?.googleOnly ? "Sign in with Google to get back in." : "You'll need your email and password to get back in.")}</p>
        {waiting ? <p className="bold">{t("Coffees not sent yet: %{n}. Signing out deletes them.", { n: waiting })}</p> : null}
        {!online ? <p className="bold">{t("You need a connection to sign out.")}</p> : null}
        <div className="btn-row">
          <Button variant="light" press={() => setConfirm(false)}>{t("Cancel")}</Button>
          <Button loading={busy} disabled={!online} onClick={signOut}>{t("Sign out")}</Button>
        </div>
      </Sheet>
    </div>
  );
}
