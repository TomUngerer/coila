import { useState, type ReactNode } from "react";
import { useMe, useUpdateMe } from "@/api/me";
import { router, Screen } from "../../../router";
import BigButton from "../../../ui/BigButton";
import { haptic } from "../../../ui/haptics";
import { t } from "../../../ui/i18n";
import Icon from "../../../ui/Icon";
import InstallRow from "../../../ui/InstallRow";
import { useInviteLink } from "../../../ui/inviteLink";
import Logo from "../../../ui/Logo";
import { MenuSwitch } from "../../../ui/Menu";
import { AlertsRow } from "../../../ui/PhoneAlerts";
import { PeopleArt } from "../../../ui/StepArt";
import { useSwipe } from "../../../ui/swipe";
import { CupDemo, TakeawayArt } from "../../../ui/WelcomeArt";
import { setWelcomed } from "../../../ui/welcomed";

function Mates() {
  const { me, url, share, copy } = useInviteLink();
  const update = useUpdateMe();
  const ninja = update.isPending ? !!update.variables?.updates.ninja : !!me?.ninja;
  return (
    <>
      <ul className="menu">
        <MenuSwitch icon="ninja" label={t("Ninja mode")} sub={t("Hides all your visits from everyone")} checked={ninja} onChange={(on) => update.mutate({ updates: { ninja: on } })} />
      </ul>
      <BigButton tone="grey" disabled={!url} onClick={"share" in navigator ? share : copy}><Icon name="user-plus" size={17} /> {t("Invite friends")}</BigButton>
    </>
  );
}

/** What Coilà does, in five screens: once for a new account (the layout sends it here), and from Settings after that. */
export default function Welcome() {
  const { data: me } = useMe();
  const update = useUpdateMe();
  const [at, setAt] = useState(0);

  const pages: { title: string; art: ReactNode; text: string; more?: ReactNode }[] = [
    { title: t("Check in and log your coffees"), art: <CupDemo label={t("Pour it again")} />, text: t("Say where you are, then what you're having. That's it.") },
    { title: t("Sitting in or to go?"), art: <TakeawayArt />, text: t("Coilà learns your usual for each, and at home too. After that, it's one tap.") },
    { title: t("Your coffees, day by day"), art: <Icon name="calendar-check" size={84} />, text: t("The Calendar keeps every café and every coffee. Forgot one? Add it to the day it was.") },
    { title: t("Find your friends"), art: me?.ninja ? <Icon name="ninja" size={92} /> : <PeopleArt friends />, text: t("See where your friends are out, and let them see you. Want a coffee in peace? Go ninja."), more: <Mates /> },
    { title: t("Ready?"), art: <Logo size={120} />, text: t("Know when your friends are out, and keep Coilà one tap away."), more: <ul className="menu"><AlertsRow /><InstallRow /></ul> },
  ];
  const last = at === pages.length - 1;
  const go = (n: number) => { setAt(Math.max(0, Math.min(pages.length - 1, n))); scrollTo(0, 0); };
  const swipe = useSwipe({ onPrev: () => go(at - 1), onNext: () => go(at + 1), canPrev: at > 0, canNext: !last });
  const done = () => {
    if (!me?.welcome) return router.back();
    setWelcomed();
    update.mutate({ updates: { welcome: false } });
    router.replace("/");
  };
  const page = pages[at];
  // The arrow goes back a page; from the first one, out, for someone who came from Settings.
  const back = at > 0 ? () => go(at - 1) : me && !me.welcome ? () => router.back() : null;
  const headerLeft = () => (back ? <button type="button" className="icon-btn" aria-label={t("Back")} onClick={back}><i className="fa-solid fa-arrow-left" aria-hidden="true" /></button> : null);
  return (
    <>
    {/* `page` and `out`: the bar only notices a new arrow when something else changes with it. */}
    <Screen options={{ headerLeft, page: at, out: !!me && !me.welcome, pageTitle: "How Coilà works" }} />
    <div className="page flow step welcome" {...swipe.handlers}>
      <div className="welcome-page" key={at} style={swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined}>
        <h1 className="step-title" aria-live="polite">{page.title}</h1>
        <div className="welcome-art">{page.art}</div>
        <div className="step-body">
          <p className="welcome-text">{page.text}</p>
          {page.more}
        </div>
      </div>
      <div className="flow-foot step-foot">
        <div className="welcome-dots">
          {pages.map((p, i) => <button key={p.title} type="button" aria-label={t("%{n} of %{total}", { n: i + 1, total: pages.length })} aria-current={i === at ? "step" : undefined} onClick={() => { haptic(); go(i); }} />)}
        </div>
        <BigButton tone={last ? "tint" : "ink"} onClick={last ? done : () => go(at + 1)}>{t(last ? "Let's go" : "Next")}</BigButton>
        <button type="button" className="step-cancel" data-off={last || undefined} disabled={last} onClick={done}>{t("skip")}</button>
      </div>
    </div>
    </>
  );
}
