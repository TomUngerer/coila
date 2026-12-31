import { thisDay } from "@/helpers/night";
import { useEffect, useState, type HTMLAttributes } from "react";
import { Wordmark } from "../../../ui/Logo";
import { useQueryClient } from "@tanstack/react-query";
import { useDaysOutBefore, useFriendsOut, useUserVisitCurrent, useUserVisitListByPeriod } from "@/api/visits";
import { useUserVisitStatsByPeriod } from "@/api/visits/visit_stats";
import { useMe } from "@/api/me";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, Screen } from "../../../router";
import PlaceLink from "../../../ui/PlaceLink";
import { hasPage, notAPlace, placeName } from "../../../ui/placePage";
import { nextCup, rocking } from "../../../ui/clink";
import BigButton from "../../../ui/BigButton";
import { TodayCup } from "../../../ui/drink/Cup";
import { rollAway, useCircle } from "../../../ui/circle";
import { CountUp } from "../../../ui/motion";
import { usePendingDrinks } from "../../../ui/pendingDrinks";
import Icon from "../../../ui/Icon";
import FriendsOut from "../../../ui/FriendsOut";
import { AlertsOffer } from "../../../ui/PhoneAlerts";
import Outings, { Coming } from "../../../ui/Outings";
import CoffeeBackdrop from "../../../ui/CoffeeBackdrop";
import { backdropOn, tapGlass } from "../../../ui/backdropOn";
import { useTilt } from "../../../ui/useTilt";
import { useUnreadCount } from "@/api/notifications";
import { useNearbyLocations } from "@/api/locations/nearby_locations";
import { Cancel } from "../../../ui/Step";
import { NoFriendsYet } from "../../../ui/FriendsOut";
import { Loading, ErrorNotice } from "../../../ui/State";
import { toast } from "../../../ui/toast";
import { haptic } from "../../../ui/haptics";
import { coffees, coffeeWord, currentLang, t } from "../../../ui/i18n";
import { useLogDrink } from "../../../ui/useLogDrink";

/** Today: what you've had at this bar, and the next thing to do. */
export default function Today() {
  const { userId } = useAuth();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { data: visit, isPending, isError, error, refetch } = useUserVisitCurrent(userId);
  const { data: today } = useUserVisitStatsByPeriod(userId, thisDay(), "day");
  const { data: todays } = useUserVisitListByPeriod(userId, thisDay(), "day");
  const { at } = useNearbyLocations(1, false);

  // The first day out, the second ("welcome back"), then any other. "Another one" is only for a coffee already had today.
  // Blank while it loads, so the words don't change under your eyes.
  const before = useDaysOutBefore(userId);
  const greeting = before.data ?? (before.fetchStatus === "fetching" ? undefined : 2);

  // Who's out goes first, so give it a moment: arriving late, it would push the buttons down under your thumb.
  const mates = useFriendsOut(userId);
  const [waited, setWaited] = useState(false);
  const [backdrop, setBackdrop] = useState(backdropOn);
  const tilts = useTilt();
  // The seventh quick tap turns the coffee behind the page on or off; the others only make the cup wobble.
  const glass = rocking(() => {
    const on = tilts ? tapGlass() : null;
    if (on === null) return false;
    setBackdrop(on);
    haptic("thud");
    toast(t(on ? "Coffee poured" : "Coffee off"));
    return true;
  });
  useEffect(() => { const id = setTimeout(() => setWaited(true), 700); return () => clearTimeout(id); }, []);

  const header = <Screen options={{ title: getString("app_name"), headerTitle: () => <h1><Wordmark height={26} /></h1>, headerTitleAlign: "center", headerStyle: { backgroundColor: "var(--bg)" }, headerShadowVisible: false, headerLeft: () => <Link href="/settings" className="icon-btn" aria-label={t("Settings")}><Icon name="gear" /></Link>, headerRight: () => <Bell /> }} />;
  if (isPending || (!visit && !isError && !waited && mates.isPending && mates.fetchStatus === "fetching")) return <>{header}<Loading /></>;
  if (isError) return <>{header}<div className="page"><ErrorNotice error={error} retry={refetch} /></div></>;

  const drinks: any[] = visit?.drinks ?? [];
  const attendees: any[] = visit?.attendees ?? [];
  // How many coffees: here, and today.
  const here = drinks.length, inAll = today?.totalDrinks ?? 0;
  // The last one: here, or at the bar before if nothing's been drunk here yet.
  const latest = (list: any[]) => [...list].sort((a, b) => (a.timestamp > b.timestamp ? 1 : -1)).at(-1);
  const lastDrink: any = latest(drinks) ?? latest(((todays?.visits as any[] | undefined) ?? []).flatMap((v) => v.drinks ?? []));
  const drunk = drinks.length > 0 || (!!lastDrink && inAll > 0);
  // Different bars today, this one included; home, work and away aren't cafés. Said from the second on.
  const bars = new Set(((todays?.visits as any[] | undefined) ?? []).map((v) => v.location?.id).filter((id) => id != null && hasPage(id))).size;
  const places = bars > 1 ? <> <span aria-hidden="true">•</span> <span className="today-places">{t("%{n} places", { n: bars })}</span></> : null;
  // Around the numbers: the first one counts up by itself.
  const inTotal = (bars > 1 ? t("That's %{total} today, in %{n} places!", { total: "#", n: "#" }) : t("That's %{total} today!", { total: "#" })).split("#");
  const severalBars = (today?.totalLocations ?? 0) > 1;

  const select = (key: string, value: unknown) => queryClient.setQueryData(["selected", key], value);
  const logDrink = () => {
    select("drink", null);
    select("location", visit!.location);
    rollAway(() => router.push("/check-in/drink"));
  };
  const addPeople = () => {
    select("users", attendees);
    select("location", visit!.location);
    rollAway(() => router.push({ pathname: "/check-in/people", params: { direct: "true" } }));
  };
  const moveOn = (place?: any) => {
    // Moving on: the step opens on its list, not on the bar being left.
    select("location", place ?? null);
    if (!visit) {
      select("users", []);
      select("drinks", []);
    }
    rollAway(() => router.push("/check-in/place"));
  };
  // Not out yet, but in a café by the look of it: a one-tap start (the check-in screen opens with it picked).
  const nearest: any = visit ? null : at;
  const q = currentLang() === "fr" ? "\u202f?" : "?";

  // Just got to a bar, nothing drunk there yet ("Welcome to Home" would be odd).
  const arrived = !!visit && !here && hasPage(visit.location.id);
  // At home or out of town: "You're at home", not "Drinks logged at".
  const away = visit && !visit.location.label ? notAPlace(visit.location.id) : null;
  const out = !!visit || inAll > 0;
  const invite = <Link href="/invite-out" className="invite-out"><Icon name="paper-plane" size={15} /> {t("Invite a friend out")}</Link>;
  const say = (key: string) => getString(`home.action_buttons.${key}`);
  const withWho = attendees.length === 0 ? say("no_users.title") : attendees.length === 1 ? say("users.title") : (getString as any)("home.action_buttons.users.title_plural", { count: attendees.length });

  return (
    <>
      {header}
      <div className="page today">
        {/* It's all in the tilting: without it, no coffee. */}
        {backdrop && tilts ? <CoffeeBackdrop n={inAll} /> : null}
        <Outings visit={visit} />
        {/* Not out yet: where your mates are helps you choose. At a bar, your glass comes first. */}
        {!visit ? <FriendsOut max={2} /> : null}
        <section className="today-glass" aria-label={away ? `${t("You're")} ${away}` : visit ? `${t("You're at")} ${placeName(visit.location)}` : getString("home.latest_visit.amount_drunk")}>
          {!visit && me?.f_name ? <p className="today-hi">{greeting === undefined ? "\u00a0" : t(greeting === 1 ? "Welcome back, %{name}!" : "Hi %{name}!", { name: me.f_name })}</p> : null}
          <div className="today-where">
            <p>{arrived ? t("Welcome to") : away ? t("You're") : visit ? t("You're at") : getString("home.latest_visit.amount_drunk")}</p>
            {visit ? <PlaceLink id={visit.location.id} className="today-place">{away ?? placeName(visit.location)}</PlaceLink>
              // Between two bars, or after the last one: what today adds up to.
              : <p className="today-place">{today ? (inAll ? <>{coffees(inAll)}{places}</> : getString("home.latest_visit.nothing")) : "\u00a0"}</p>}
            {visit && !here ? <p className="today-none">{t(inAll > 0 ? "nothing drunk here yet" : "nothing drunk yet!")}</p> : null}
          </div>
          {me?.ninja ? <Link href="/settings" className="today-private"><Icon name="ninja" size={16} /> {t("Ninja mode")}</Link> : visit?.is_private ? <p className="today-private"><Icon name="ninja" size={16} /> {t("Private visit")}</p> : null}
          <TodayGlass n={visit ? here : inAll} toGo={(visit ? here : inAll) > 0 && !!lastDrink?.to_go} touch={glass} />
          {here ? (
            <p className="today-amount">
              <small>{t("You've had")}</small>
              <b><CountUp value={here} pop /> {coffeeWord(here)} {t("here")}</b>
              {severalBars ? <small>{inTotal[0]}<b><CountUp value={inAll} pop /></b>{inTotal[1]}{inTotal.length > 2 ? <><b>{bars}</b>{inTotal[2]}</> : null}</small> : null}
            </p>
          ) : visit && inAll > 0 ? (
            // A new bar, but not the first of the day: what's already been drunk stays in sight.
            <p className="today-amount">
              <small>{t("So far:")}</small>
              <b>{coffees(inAll)}</b>{places}
            </p>
          ) : visit ? null : <p className="today-amount today-ready">{greeting === undefined || !today ? "\u00a0" : inAll ? t("Ready for another one?") : greeting === 0 ? say("first.title") : t("Fancy a coffee?")}</p>}
          <PendingNote />
          {out ? invite : null}
          <Coming />
        </section>

        <div className="today-go">
          {visit ? (
            <>
              <div className="today-row">
                {/* Orange for the first one; after that, orange is "again". */}
                <BigButton tone={drunk ? "ink" : "tint"} className="today-log" onClick={logDrink} sub={say("drinks.subtitle")}>{say(drunk ? "drinks.title" : "no_drinks.title")}</BigButton>
                {drunk ? <SameAgain visit={visit} last={lastDrink} /> : null}
              </div>
              {/* The rest on one line, so it's all in sight above the menu. */}
              <div className="today-row today-more">
              <BigButton tone="grey" onClick={addPeople} sub={attendees.length ? say("users.subtitle") : undefined}>{withWho.split(/(\d+)/).map((part: string, i: number) => (i % 2 ? <b key={i}>{part}</b> : part))}</BigButton>
              <BigButton tone="grey" onClick={() => moveOn()}>{say("location.title")}</BigButton>
              </div>
              {here ? null : <Cancel visitId={visit.id} />}
            </>
          ) : (
            <BigButton className="today-checkin" onClick={() => moveOn()}>{say("first.subtitle")}</BigButton>
          )}
          {nearest ? (
            <button type="button" className="today-near" onClick={() => { haptic(); moveOn(nearest); }}>
              <span>{t("Looks like you're at")} <b>{nearest.name}</b>{q}</span>
            </button>
          ) : null}
        </div>
        {out ? null : invite}
        {visit ? <FriendsOut except={attendees.map(String)} at={visit.location?.id} /> : null}
        <NoFriendsYet />
        {here && lastDrink ? <GoodChoice key={here} drink={lastDrink} n={here} /> : null}
        {/* The first day, once there's a coffee: what notifications are for makes sense by then. */}
        {here && greeting === 0 ? <AlertsOffer once /> : null}
      </div>
    </>
  );
}

/** Your cup, on a circle that gives way to the check-in steps'. How you had the last one says which: to sit with, or to go. */
function TodayGlass({ n, toGo, touch }: { n: number; toGo: boolean; touch: HTMLAttributes<HTMLSpanElement> }) {
  const circle = useCircle<HTMLSpanElement>("today");
  return <div className="glass-bar"><TodayCup ref={circle} toGo={toGo} n={n} size={82} touch={touch} /></div>;
}

/** Just logged: a word about it, and its page, once the cup has landed. Last on the page, so nothing moves to make room. */
const JUST_LOGGED = 10 * 60_000;
const PRAISE = ["%{name}, good choice!", "%{name}, always a good idea!", "%{name}, nice one!"];
function GoodChoice({ drink, n }: { drink: any; n: number }) {
  const [fresh] = useState(() => Date.now() - new Date(drink.timestamp).getTime() < JUST_LOGGED);
  if (!fresh || !drink.name) return null;
  return <p className="step-note no-friends good-choice">{t(PRAISE[(n - 1) % PRAISE.length], { name: drink.name })} <Link href={`/drinks/${drink.drink_id}`}>{t("Read more about it")}</Link></p>;
}

/** Drinks logged without signal, still waiting to be sent. */
function PendingNote() {
  const pending = usePendingDrinks();
  if (!pending.length) return null;
  return <p className="pending-note" role="status"><i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" /> {t("%{n} waiting to send", { n: pending.length })}</p>;
}

/** Log the last drink again in one tap. It names what it repeats; the toast can undo it. */
function SameAgain({ visit, last }: { visit: any; last: any }) {
  const { getString } = useStrings();
  const { log, isPending } = useLogDrink();
  // The icon turns once per tap.
  const [turns, setTurns] = useState(0);
  const again = () => {
    if (!last || isPending) return;
    setTurns((n) => n + 1);
    nextCup();
    log(visit, { id: last.drink_id, name: last.name, to_go: last.to_go }, { label: t("Another one logged") });
  };
  // What it logs, on the button: at a new café nothing else says so.
  const what = last?.name ?? "";
  return (
    <BigButton small tone="tint" className="same-again" onClick={again} disabled={isPending} label={`${getString("home.latest_visit.same_again")}: ${what}`} sub={what || t("again")}>
      <Icon name="repeat" size={20} className="same-again-icon" style={{ transform: `rotate(${turns * 180}deg)` }} />
    </BigButton>
  );
}

/** The bell, top right on Today, with a dot while something's unread. */
function Bell() {
  const unread = useUnreadCount();
  return (
    <Link href="/notifications" className="icon-btn bell" aria-label={unread ? t("Notifications, %{n} unread", { n: unread }) : t("Notifications")}>
      <Icon name="bell" />
      {unread ? <span className="bell-dot" aria-hidden="true" /> : null}
    </Link>
  );
}
