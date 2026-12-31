import { thisDay } from "@/helpers/night";
import CoilaCapWon from "../../ui/CoilaCapWon";
import CarriedToast from "../../ui/CarriedToast";
import { useAuth } from "@/providers/AuthProvider";
import { useReadNotification, useUnreadCount } from "@/api/notifications";
import { useMe } from "@/api/me";
import { Link, Redirect, router, Slot, useCleanPath } from "../../router";
import { matchPath, ShellContext } from "../../routing";
import OfflineBar from "../../offline/OfflineBar";
import NewVersion from "../../offline/NewVersion";
import { api, q } from "@/lib/convex";
import Avatar from "../../ui/Avatar";
import Face from "../../ui/Face";
import Icon from "../../ui/Icon";
import { Loading } from "../../ui/State";
import { Wordmark } from "../../ui/Logo";
import { t } from "../../ui/i18n";
import { FEATURES } from "../../ui/features";
import { menuOn } from "../../ui/menuOn";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invitedBy, keepInvite, takeInvite } from "../../ui/invited";
import { welcomed } from "../../ui/welcomed";
import { refreshAlerts } from "../../ui/pushOn";
import { flush } from "../../ui/pendingDrinks";
import { useStickMan } from "../../ui/stickMan";

/** Send drinks logged offline: on open, when the connection comes back, and every 30 s. */
function PendingSync({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const run = () => flush(userId, () => {
      queryClient.invalidateQueries({ queryKey: ["user_visits"] });
      queryClient.invalidateQueries({ queryKey: ["user_visit_stats"] });
      // Today may not be the page on screen: its saved copy must have the drink too.
      queryClient.query({ queryKey: ["user_visits", userId, "current"], queryFn: () => q(api.visits.currentVisit, { userId: userId as any, now: Date.now() }) }).catch(() => {});
    });
    run();
    window.addEventListener("online", run);
    const timer = setInterval(run, 30_000);
    return () => { window.removeEventListener("online", run); clearInterval(timer); };
  }, [queryClient, userId]);
  return null;
}

/** Notifications on this phone: a tap on one opens its screen here, and one arriving updates the bell. */
function Alerts() {
  const queryClient = useQueryClient();
  const { mutate: read } = useReadNotification();
  useEffect(() => {
    refreshAlerts();
    // Opened from one on the phone: `note` says which, so it counts as read.
    const opened = (url: string) => { const id = new URL(url, location.origin).searchParams.get("note"); if (id) read(id); };
    opened(location.href);
    if (!("serviceWorker" in navigator)) return;
    const heard = ({ data }: MessageEvent) => {
      if (data?.coila === "open" && typeof data.url === "string" && data.url.startsWith("/")) { router.push(data.url); opened(data.url); }
      if (data?.coila) for (const k of ["notifications", "outings"]) queryClient.invalidateQueries({ queryKey: [k] });
    };
    navigator.serviceWorker.addEventListener("message", heard);
    return () => navigator.serviceWorker.removeEventListener("message", heard);
  }, [queryClient, read]);
  return null;
}

/** An invite link leads to making an account, and is opened once that's done; anything else, to signing in. */
function SignedOut() {
  useState(keepInvite);
  return <Redirect href={invitedBy() ? "/sign-up" : "/sign-in"} />;
}

/** They had an account already: the invite link they came with. */
function Invited() {
  useEffect(() => { const to = takeInvite(); if (to) router.replace(to); }, []);
  return null;
}

/**
 * The signed-in app: the menu (bottom bar on phones, rail or sidebar on
 * wider screens, where it stays on every screen) and the current screen.
 */
export default function UserLayout() {
  const { userId } = useAuth();
  const { data: me } = useMe();
  const path = useCleanPath();
  // Readable before making an account: the sign-up form links to them.
  if (!userId && (path === "/settings/privacy-policy" || path === "/settings/terms-and-conditions")) return <main className="shell-main" id="main"><Slot /></main>;
  if (!userId) return <SignedOut />;
  // A switched-off feature's addresses lead back to Today.
  if (!FEATURES.crawls && (path === "/crawls" || path.startsWith("/crawls/"))) return <Redirect href="/" />;
  // A new account starts with what Coilà does. One that came by an invite starts with whoever invited them instead, and
  // never sees Today go by first.
  if (invitedBy() && path !== "/joined") {
    if (!me) return <Loading />;
    if (me.welcome && !welcomed()) return <Redirect href="/joined" />;
  } else if (me?.welcome && !welcomed() && path === "/") return <Redirect href="/welcome" />;
  const withMenu = menuOn(path) || !matchPath(path); // an address that leads nowhere has it too
  return (
    <ShellContext.Provider value={true}>
    <div className="shell">
      <PendingSync userId={userId} />
      <Alerts />
      {path === "/joined" ? null : <Invited />}
      {path === "/welcome" || path === "/joined" ? null : <CoilaCapWon />}
      <CarriedToast />
      <AppNav path={path} hiddenOnPhone={!withMenu} userId={userId} />
      <main className={`shell-main ${withMenu ? "has-bottombar" : ""}`} id="main">
        <OfflineBar />
        <NewVersion />
        <Slot />
      </main>
      <ForPhones />
    </div>
    </ShellContext.Provider>
  );
}

/** The empty side of a wide window. Put away, it stays away on this computer. */
const NO_SIDE = "coila-side-off";
function ForPhones() {
  const [off, setOff] = useState(() => { try { return !!localStorage.getItem(NO_SIDE); } catch { return false; } });
  if (off) return null;
  const hide = () => { setOff(true); try { localStorage.setItem(NO_SIDE, "1"); } catch { /* blocked storage: back next time */ } };
  return <aside className="shell-rest"><Face id={3} size={112} /><p>{t("This app is meant for phones really...")}</p><button type="button" className="step-cancel" onClick={hide}>{t("Hide this side")}</button></aside>;
}

function AppNav({ path, hiddenOnPhone, userId }: { path: string; hiddenOnPhone: boolean; userId: string }) {
  const { data: me } = useMe();
  const day = thisDay().getDate();
  const man = useStickMan(userId);
  const unread = useUnreadCount();
  const is = (p: string) => (p === "/" ? path === "/" : path === p || path.startsWith(p + "/"));
  // The section a page belongs to stays lit in the menu.
  const inMe = ["/settings", "/groups", "/invite"].some(is), inCalendar = is("/stats") || is("/recap");
  // Someone's page, a coffee's or a café's keeps the tab it was opened from.
  const loose = path.startsWith("/@") || is("/drinks") || is("/places");
  const tab = is("/calendar") || inCalendar ? "/calendar" : is("/me") || inMe ? "/me" : is("/explore") ? "/explore" : path === "/" ? "/" : null;
  const from = useRef("/explore");
  if (tab) from.current = tab;
  const lit = tab ?? (loose ? from.current : null);
  const items = [
    { href: "/", label: t("Today"), icon: <span className="nav-glass"><Icon name="coffee-empty" size={20} /><Icon name="coffee-cup" size={20} /></span> },
    { href: "/explore", label: t("Explore"), icon: <Icon name={man.icon} size={20} style={man.mirrored ? { transform: "scaleX(-1)" } : undefined} /> },
    { href: "/calendar", label: t("Calendar"), icon: <span className="nav-date"><span>{day}</span></span> },
  ];
  return (
    <nav className="nav" aria-label={t("Main")} data-hidden={hiddenOnPhone}>
      <Link href="/" className="nav-brand" aria-label={t("Coilà, Today")}>
        <Wordmark height={26} />
      </Link>
      <ul className="nav-list">
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} replace className="nav-item" aria-current={is(it.href) ? "page" : it.href === lit ? "true" : undefined}>
              <span className="nav-icon">{it.icon}</span>
              <span className="nav-label">{it.label}</span>
            </Link>
          </li>
        ))}
        {FEATURES.crawls ? <li className="nav-wide-only">
          <Link href="/crawls" replace className="nav-item" aria-current={is("/crawls") ? "page" : undefined}>
            <span className="nav-icon"><Icon name="person-crawling" size={22} /></span>
            <span className="nav-label">{t("Coffee crawls")}</span>
          </Link>
        </li> : null}
        <li>
          <Link href="/me" replace className="nav-item nav-item--me" aria-current={is("/me") ? "page" : lit === "/me" ? "true" : undefined} aria-label={me?.username ? `${t("Me")}, @${me.username}` : t("Me")}>
            <span className="nav-icon"><Avatar userId={userId} size={44} /></span>
            <span className="nav-label">{t("Me")}</span>
          </Link>
        </li>
      </ul>
      <div className="nav-extra">
        <Link href="/notifications" className="nav-item" aria-current={is("/notifications") ? "page" : undefined} aria-label={unread ? t("Notifications, %{n} unread", { n: unread }) : undefined}>
          <span className="nav-icon"><Icon name="bell" size={20} />{unread ? <span className="bell-dot" aria-hidden="true" /> : null}</span>
          <span className="nav-label">{t("Notifications")}</span>
        </Link>
        {/* The sidebar only (like this whole group): on phones it's the month at the top of the Calendar. */}
        <Link href="/recap" className="nav-item" aria-current={is("/recap") ? "page" : undefined}>
          <span className="nav-icon"><Icon name="chart-simple" size={20} /></span>
          <span className="nav-label">{t("Your month")}</span>
        </Link>
        <Link href="/settings" className="nav-item" aria-current={is("/settings") ? "page" : undefined}>
          <span className="nav-icon"><Icon name="gear" size={20} /></span>
          <span className="nav-label">{t("Settings")}</span>
        </Link>
      </div>
    </nav>
  );
}
