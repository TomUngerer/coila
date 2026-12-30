import { useState } from "react";
import Button from "./Button";
import { MenuRow } from "./Menu";
import Sheet from "./Sheet";
import { t } from "./i18n";
import { apple, askInstall, useInstall } from "./install";

/** "Install Coilà" in Settings: the browser's own question where it has one, how to do it by hand elsewhere. */
export default function InstallRow() {
  const state = useInstall();
  const [open, setOpen] = useState(false);
  if (state === "no") return null;
  return (
    <>
      <MenuRow icon="download" label={t("Install Coilà")} sub={t("Its own icon, and no address bar")} onClick={() => (state === "ask" ? void askInstall().catch(() => setOpen(true)) : setOpen(true))} />
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Install Coilà")}>
        <p>{apple()
          ? t("Tap Share in your browser, then Add to Home Screen, and open Coilà from there.")
          : t("Open your browser's menu (⋮), tap Add to Home screen, and open Coilà from there.")}</p>
        <div className="btn-row"><Button press={() => setOpen(false)}>{t("OK")}</Button></div>
      </Sheet>
    </>
  );
}
