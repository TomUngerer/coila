/** Profile parts shared by Me and other people's pages. */
import { thisDay } from "@/helpers/night";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CountUp } from "./motion";
import { useSwipe } from "./swipe";
import { sendOff, slideIn, there } from "./clink";
import { addDays, addMonths, addWeeks, differenceInHours, format, formatDistanceToNow, isSameDay, isSameMonth, isSameWeek, subDays } from "date-fns";
import { fr } from "date-fns/locale";
import { useBuddies } from "@/api/friends";
import { useUserVisitLatest } from "@/api/visits";
import { useUserVisitCount, useUserVisitStats, useUserVisitStatsByPeriod } from "@/api/visits/visit_stats";
import { useTastes } from "@/api/tastes";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import useStrings from "@/constants/strings";
import { Link, router } from "../router";
import Avatar from "./Avatar";
import CoffeeAmount from "./drink/Cup";
import { Dancers, Glass } from "./StepArt";
import PlaceLink from "./PlaceLink";
import { hasPage, placeName } from "./placePage";
import Icon from "./Icon";
import { Card, Stats } from "./detail";
import { Segmented } from "./Field";
import VisitDetails, { type Which } from "./VisitDetails";
import { useSlant } from "./slant";
import { FollowButton } from "./rows";
import { t } from "./i18n";

/** Someone else's header: Me's slanted top and photo, moving the same way, with the button to buddy up. It holds the way back: the page has no bar. */
export function ProfileHeader({ user, code, ask }: { user: any; code?: string; ask?: boolean }) {
  const { language } = useStrings();
  const { head } = useSlant();
  const name = [user.f_name, user.l_name].filter(Boolean).join(" ");
  return (
    <header className="me-head" ref={head}>
      <div className="me-top">
        <button type="button" className="icon-btn" aria-label={t("Back")} onClick={router.back}><i className="fa-solid fa-arrow-left" aria-hidden="true" /></button>
        <p>{user.created_at ? <>{t("Joined in")}<b>{format(new Date(user.created_at), "MMM yyyy", { locale: language === "fr" ? fr : undefined })}</b></> : null}</p>
      </div>
      <div className="me-photo"><Avatar userId={user.user_id} size={136} /></div>
      <h1 className="me-name">{name || user.username}</h1>
      {name ? <p className="me-user">@{user.username}</p> : null}
      <dl className="profile-counts">
        <Count userId={user.user_id} username={user.username} type="friends" />
      </dl>
      <FollowButton userId={user.user_id} code={code} ask={ask} />
      <LastSeen userId={user.user_id} />
    </header>
  );
}

/**
 * Me: a white top cut on a slant, your photo across it, Settings and your buddies either side.
 * Scrolling down levels the slant and takes the two buttons to the top corners, where they stay (--p, 0 to 1).
 */
export function MeHeader({ user }: { user: any }) {
  const { getString, language } = useStrings();
  const { data: last } = useUserVisitLatest(user.user_id);
  const locale = language === "fr" ? fr : undefined;
  const { head, corners } = useSlant();
  return (
    <>
    <nav className="me-corners" ref={corners} aria-label={t("Me")}>
      <Link href="/stats" className="me-round" aria-label={t("Stats")}><Icon name="chart-simple" size={20} /><small aria-hidden="true">{t("Stats")}</small></Link>
      <Link href="/settings" className="me-round" aria-label={t("Settings")}><Icon name="gear" size={22} /><small aria-hidden="true">{t("Settings")}</small></Link>
    </nav>
    <header className="me-head" ref={head}>
      <div className="me-top">
        <p>{last?.location ? <>{hasPage(last.location.id) ? getString("user.last_seen") : t("Last seen")}<PlaceLink id={last.location.id}>{placeName(last.location)}</PlaceLink></> : null}</p>
        <p>{user.created_at ? <>{t("Joined in")}<b>{format(new Date(user.created_at), "MMM yyyy", { locale })}</b></> : null}</p>
      </div>
      <div className="me-photo">
        <Avatar userId={user.user_id} size={136} />
      </div>
      <h1 className="me-name">{[user.f_name, user.l_name].filter(Boolean).join(" ") || user.username}</h1>
      <p className="me-user">@{user.username}</p>
      <dl className="profile-counts">
        <Count userId={user.user_id} type="friends" />
        <Count userId={user.user_id} type="asked" />
      </dl>
    </header>
    </>
  );
}

/** `username`: someone else's; left out, the count is yours. */
function Count({ userId, username, type }: { userId: string; username?: string; type: "asked" | "friends" }) {
  const { getString } = useStrings();
  const { buddies, asked, isPending } = useBuddies(userId);
  return (
    <div>
      <dt>{type === "asked" ? t("Requests") : getString("user.following_label")}</dt>
      <dd><Link href={`${username ? `/@${username}` : "/me"}/relationships?type=${type}`} className="count-link">{isPending ? "\u00a0" : (type === "asked" ? asked : buddies).length}</Link></dd>
    </div>
  );
}

/** "● Bar du Port, 2 hours ago" (green within the hour). */
export function LastSeen({ userId }: { userId: string }) {
  const { language } = useStrings();
  const { data } = useUserVisitLatest(userId);
  if (!data?.location || !data.timestamp) return null;
  const fresh = differenceInHours(new Date(), new Date(data.timestamp)) < 1;
  // Still checked in: say "there now, since 18 h 49", not "seen an hour ago".
  const here = data.expires ? new Date(data.expires).getTime() > Date.now() : false;
  const since = format(new Date(data.timestamp), language === "fr" ? "H' h 'mm" : "HH:mm");
  return (
    <p className="last-seen">
      <span className="dot" style={{ background: here || fresh ? "var(--green)" : "var(--tint)" }} aria-hidden="true" />
      <span className="sr-only">{t(here ? "There now:" : "Last seen at")}</span>
      <PlaceLink id={data.location.id} className="bold">{placeName(data.location)}</PlaceLink>
      <span className="muted">{here ? t("there now, since %{time}", { time: since }) : formatDistanceToNow(new Date(data.timestamp), { addSuffix: true, locale: language === "fr" ? fr : undefined })}</span>
    </p>
  );
}

/** Check-ins, unique drinks, unique venues. */
export function UserTotals({ userId }: { userId: string }) {
  const { getString } = useStrings();
  const { data: count = 0 } = useUserVisitCount(userId);
  const { data: s } = useUserVisitStats(userId);
  return (
    <Stats items={[
      { icon: <Icon name="calendar-check" />, label: getString("user.checkins"), value: count },
      { icon: <Icon name="coffee-cup" />, label: getString("user.unique_drinks"), value: s?.totalUniqueDrinks ?? 0 },
      { icon: <Icon name="location-dot" />, label: getString("user.unique_venues"), value: s?.totalUniqueLocations ?? 0 },
    ]} />
  );
}

type Period = "day" | "week" | "month" | "total";
const PERIODS: Period[] = ["day", "week", "month", "total"];

/** Day / Week / Month / Total: how much, where, with how many people. */
export function PeriodStats({ userId }: { userId: string }) {
  const { getString, language } = useStrings();
  const [period, setPeriod] = useState<Period>("day");
  const [date, setDate] = useState(thisDay);
  const locale = language === "fr" ? fr : undefined;
  const byPeriod = useUserVisitStatsByPeriod(userId, date, period === "total" ? "day" : period);
  const total = useUserVisitStats(userId);
  const s: any = period === "total" ? total.data : byPeriod.data;
  const loading = period === "total" ? total.isPending : byPeriod.isPending || byPeriod.isPlaceholderData; // still the last period's figures

  const dir = useRef<"prev" | "next" | "none">("none");
  const step = (n: number) => (dir.current = n < 0 ? "prev" : "next", leave(n < 0 ? 1 : -1), setDate((d) => (period === "day" ? addDays(d, n) : period === "week" ? addWeeks(d, n) : addMonths(d, n))));
  const now = thisDay();
  const atNow = period === "day" ? isSameDay(date, now) : period === "week" ? isSameWeek(date, now, { weekStartsOn: 1 }) : isSameMonth(date, now);
  const label = useMemo(() => {
    if (period === "day") return isSameDay(date, now) ? getString("me.today") : isSameDay(date, subDays(now, 1)) ? getString("me.yesterday") : format(date, "EEEE d MMMM", { locale });
    if (period === "week") return atNow ? getString("me.this_week") : t("Week of %{date}", { date: format(date, "d MMM", { locale }) });
    if (period === "month") return atNow ? getString("me.this_month") : format(date, "MMMM yyyy", { locale });
    return getString("me.total");
  }, [period, date, atNow, language]);
  const swipe = useSwipe({ onPrev: () => step(-1), onNext: () => step(1), canPrev: period !== "total", canNext: period !== "total" && !atNow });
  const venues = s?.totalUniqueLocations ?? 0;
  const kinds = s?.totalUniqueDrinks ?? 0;
  const met = s?.totalAttendees ?? 0;
  // What the two drawings show: they wait for the next period's figures, so the cup doesn't drain and refill in between.
  const [drawn, setDrawn] = useState({ n: 0, met: 0, of: "" });
  const n = s?.totalDrinks ?? 0, of = `${period}-${label}`;
  const waiting = drawn.of !== of;
  if (!loading && (drawn.n !== n || drawn.met !== met || drawn.of !== of)) setDrawn({ n, met, of });

  // Its light stays: one period's glass is sent off along the bar, and the next one's slides in once it's known (clink.ts).
  const [open, setOpen] = useState<Which | null>(null);
  const press = (which: Which, name: string, count: number) => ({ name: t(name), run: () => setOpen(which), off: !count });
  const amount = useRef<HTMLDivElement>(null), going = useRef<1 | -1 | 0>(0);
  const glasses = () => [...(amount.current?.querySelectorAll<HTMLElement>(".glass--disc") ?? [])];
  function leave(to: 1 | -1) {
    going.current = to;
    const all = glasses();
    if (!waiting) sendOff(all, to, all.length === 1);
  }
  useLayoutEffect(() => {
    const all = glasses();
    if (going.current) slideIn(all, going.current, all.length === 1);
    going.current = 0;
  }, [drawn.of]);

  return (
    <section className="card stack period-card" aria-label={t("Your coffees by period")}>
      <Segmented<Period>
        label={t("Period")}
        value={period}
        onChange={(p) => { dir.current = "none"; if (p !== period) leave(PERIODS.indexOf(p) > PERIODS.indexOf(period) ? -1 : 1); setPeriod(p); setDate(thisDay()); }}
        options={PERIODS.map((p) => ({ value: p, label: getString(`me.${p}`) }))}
      />
      <div className="period-nav">
        {period !== "total" ? <button type="button" className="icon-btn" aria-label={t("Previous")} onClick={() => step(-1)}><Icon name="chevron-left" /></button> : <span />}
        <p className="bold period-label" aria-live="polite"><span key={label} data-dir={dir.current}>{label}</span></p>
        {period !== "total" ? <button type="button" className="icon-btn" aria-label={t("Next")} onClick={() => step(1)} disabled={atNow}><Icon name="chevron-right" /></button> : <span />}
      </div>
      {/* Swiping anywhere here changes the period, but only the glass moves with the finger:
          the places / kinds / mates row stays put and its numbers count to the new values. */}
      <div className="swipe-zone" {...swipe.handlers} data-dragging={swipe.dragging || undefined}>
      {!drawn.of ? <div className="skeleton" style={{ height: 150 }} /> : (
        <div ref={amount} className="amount-swap" data-waiting={waiting || undefined} style={{ "--dx": `${swipe.dx}px`, "--there": there(swipe.dx) } as CSSProperties}>
          <CoffeeAmount n={drawn.n} size={70} round={drawn.of} />
        </div>
      )}
      <Stats tight items={[
        { icon: <Icon name="location-dot" />, label: getString(venues === 1 ? "me.stat_place" : "me.stat_places"), value: <CountUp value={venues} />, press: press("places", "Where you went", venues) },
        { icon: <Glass n={drawn.n} />, label: getString(kinds === 1 ? "me.stat_kind" : "me.stat_kinds"), value: <CountUp value={kinds} />, press: press("drinks", "What you drank", kinds) },
        { icon: <Dancers n={drawn.met} />, label: getString(met === 1 ? "me.stat_mate" : "me.stat_mates"), value: <CountUp value={met} />, press: press("mates", "Who you were with", met) },
      ]} />
      </div>
      <VisitDetails which={open} onClose={() => setOpen(null)} date={date} period={period} label={label} />
    </section>
  );
}

export function Favourites({ userId }: { userId: string }) {
  const { getString } = useStrings();
  const { data: rated = [] } = useTastes(userId, 5);
  const drinks = rated.filter((x) => x.liked);
  const { data: places = [] } = useUserFavouriteLocationsList(userId, 5);
  if (!drinks.length && !places.length) return null;
  return (
    <div className="grid grid--2">
      {drinks.length ? (
        <Card title={getString("user.favourite_drinks")} icon={<Icon name="coffee-cup" />}>
          <ol className="found-at">{drinks.map((x) => <li key={x.id}><Link href={`/drinks/${x.drink.id}`} className="bold">{x.drink.name}</Link> <span className="muted">{placeName(x.location)}</span></li>)}</ol>
        </Card>
      ) : null}
      {places.length ? (
        <Card title={getString("user.favourite_locations")} icon={<Icon name="location-dot" />}>
          <ol className="found-at">{places.map((f: any) => f.location ? <li key={f.location.id}><PlaceLink id={f.location.id} className="bold">{f.location.name}</PlaceLink></li> : null)}</ol>
        </Card>
      ) : null}
    </div>
  );
}
