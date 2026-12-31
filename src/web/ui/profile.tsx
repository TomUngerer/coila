/** Profile parts shared by Me and other people's pages. */
import { differenceInHours, format, formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { useBuddies } from "@/api/friends";
import { useUserVisitLatest } from "@/api/visits";
import { useUserVisitCount, useUserVisitStats } from "@/api/visits/visit_stats";
import { useTastes } from "@/api/tastes";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import useStrings from "@/constants/strings";
import { Link, router } from "../router";
import Avatar from "./Avatar";
import PlaceLink from "./PlaceLink";
import { placeName } from "./placePage";
import Icon from "./Icon";
import { Card, Stats } from "./detail";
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
      <Link href="/recap" className="me-round" aria-label={t("Your month")}><Icon name="chart-simple" size={20} /><small aria-hidden="true">{t("Month")}</small></Link>
      <Link href="/settings" className="me-round" aria-label={t("Settings")}><Icon name="gear" size={22} /><small aria-hidden="true">{t("Settings")}</small></Link>
    </nav>
    <header className="me-head" ref={head}>
      <div className="me-top">
        <p>{last?.location ? <>{getString("user.last_seen")}<PlaceLink id={last.location.id}>{placeName(last.location)}</PlaceLink></> : null}</p>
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
