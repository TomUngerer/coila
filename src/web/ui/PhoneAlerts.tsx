import { useState } from "react";
import BigButton from "./BigButton";
import { MenuGroup, MenuSwitch } from "./Menu";
import { friendlyError } from "./errors";
import { t } from "./i18n";
import { usePhoneAlerts, type AlertState } from "./pushOn";
import { toast } from "./toast";

const why = (s: AlertState | null) =>
  s === "install" ? t("On iPhone, add Coilà to your home screen first: tap Share, then Add to Home Screen, and open it from there.")
  : s === "blocked" ? t("Notifications are blocked for Coilà. Allow them in your browser's or phone's settings.")
  : s === "none" ? t("This browser can't get notifications.")
  : t("Invites, friends heading your way and nearby coffees, even when Coilà is closed.");

function useAlertSwitch() {
  const alerts = usePhoneAlerts();
  const set = async (on: boolean) => {
    if (alerts.state !== "on" && alerts.state !== "off") return toast(why(alerts.state), "error");
    try { await alerts.set(on); } catch (e) { toast(friendlyError(e as Error, t("Couldn't turn that on. Try again.")), "error"); }
  };
  return { ...alerts, set };
}

/** In Settings. */
export function AlertsSetting() {
  const { state, busy, set } = useAlertSwitch();
  return (
    <MenuGroup title={t("On this phone")} note={why(state)}>
      <MenuSwitch icon="bell" label={t("Phone notifications")} checked={state === "on" !== busy} onChange={(on) => { if (!busy) set(on); }} />
    </MenuGroup>
  );
}

/** The switch alone, where the browser can do it. */
export function AlertsRow() {
  const { state, busy, set } = useAlertSwitch();
  if (state === null || state === "none") return null;
  return <MenuSwitch icon="bell" label={t("Phone notifications")} sub={t("Invites and friends on the way")} checked={state === "on" !== busy} onChange={(on) => { if (!busy) set(on); }} />;
}

/** Above the list of notifications, until they're on. `once`: after a first coffee, where "Not now" puts it away. */
const NO = "coila-alerts-no";
const saidNo = () => { try { return !!localStorage.getItem(NO); } catch { return false; } };
export function AlertsOffer({ once }: { once?: boolean }) {
  const { state, busy, set } = useAlertSwitch();
  const [no, setNo] = useState(() => !!once && saidNo());
  if (no || (state !== "off" && state !== "install")) return null;
  const notNow = () => { setNo(true); try { localStorage.setItem(NO, "1"); } catch { /* blocked storage: asked again next time */ } };
  return (
    <section className="outing alerts-offer">
      <p>{once || state === "off" ? <span className="outing-place">{once ? t("Know when your friends are out?") : t("Get them on your phone?")}</span> : null}{why(state)}</p>
      {state === "off" ? <BigButton tone="tint" loading={busy} onClick={() => set(true)}>{t("Turn on")}</BigButton> : null}
      {once ? <button type="button" className="step-cancel" onClick={notNow}>{t("Not now")}</button> : null}
    </section>
  );
}
