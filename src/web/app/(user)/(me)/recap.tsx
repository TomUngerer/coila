import type { ReactNode } from "react";
import { addMonths, format, isSameMonth, isThisYear, startOfMonth, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { useRecap } from "@/api/recap";
import { useUserDislikedLocationsList } from "@/api/dislikes/locations";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import { useLocationCount } from "@/api/locations";
import { useTastes } from "@/api/tastes";
import { useUsuals } from "@/api/visits/usuals";
import { useUserVisitStats } from "@/api/visits/visit_stats";
import { thisDay } from "@/helpers/night";
import { useAuth } from "@/providers/AuthProvider";
import { Link, router, Screen, useLocalSearchParams } from "../../../router";
import AvatarLinks from "../../../ui/AvatarLinks";
import { beanName } from "../../../ui/beans";
import Cap from "../../../ui/Cap";
import { coming } from "../../../ui/coming";
import { currentLang, nf, t } from "../../../ui/i18n";
import Icon from "../../../ui/Icon";
import { DrinkRow } from "../../../ui/rows";
import { Empty, ErrorNotice, Loading } from "../../../ui/State";
import { Tally, TallyOf } from "../../../ui/Tally";

/** A month looked back on (`month=2026-12`), then what you have and like since the beginning. Opened from the Calendar. */
export default function Recap() {
  const { userId } = useAuth();
  const { month: asked } = useLocalSearchParams<{ month?: string }>();
  const now = startOfMonth(thisDay()), given = new Date(`${asked}-01T00:00:00`);
  const month = isNaN(+given) || given > now ? now : given;
  const recap = useRecap(month), it = recap.data;
  const usuals = useUsuals(), stats = useUserVisitStats(userId);
  const tastes = useTastes(userId, 999), places = useUserFavouriteLocationsList(userId, 999), not = useUserDislikedLocationsList(userId, 999);
  if (coming(recap, usuals, stats, tastes, places, not)) return <Loading />;
  if (recap.error && !it) return <div className="page"><ErrorNotice error={recap.error} retry={recap.refetch} /></div>;
  const locale = currentLang() === "fr" ? fr : undefined;
  const name = format(month, isThisYear(month) ? "MMMM" : "MMMM yyyy", { locale });
  const go = (d: Date) => router.replace({ pathname: "/recap", params: isSameMonth(d, now) ? {} : { month: format(d, "yyyy-MM") } });
  const empty = !it?.visits;
  return (
    <>
      <Screen options={{ title: t("Your month"), headerTitleAlign: "center", headerStyle: { backgroundColor: "var(--bg)" }, headerShadowVisible: false }} />
      <div className="page page--wide slab recap picker">
        <nav className="recap-nav" aria-label={t("Month")}>
          <button type="button" className="icon-btn" aria-label={t("Previous month")} disabled={!it?.first || it.first >= +month} onClick={() => go(subMonths(month, 1))}><Icon name="chevron-left" /></button>
          <h2 aria-live="polite">{name}</h2>
          <button type="button" className="icon-btn" aria-label={t("Next month")} disabled={isSameMonth(month, now)} onClick={() => go(addMonths(month, 1))}><Icon name="chevron-right" /></button>
        </nav>
        {empty ? <Empty title={t("Nothing this month.")}>{t("Your coffees, cafés and friends of the month will show up here.")}</Empty> : (
          <div className="recap-parts">
            <Part title={t("New to you")}>
              {it.discovered.length ? <>
                <p className="recap-big">{t(it.discovered.length === 1 ? "1 new café" : "%{n} new cafés", { n: nf(it.discovered.length) })}</p>
                <Names list={it.discovered} />
              </> : <p>{t("No new café this month. Any on your list?")}</p>}
            </Part>
            {it.usual ? <Part title={t("Your usual this month")}><p className="recap-big"><Link href={`/drinks/${it.usual.num}`}>{it.usual.name}</Link></p></Part> : null}
            {it.saw.length ? <Part title={t("Who you saw")}><AvatarLinks userIds={it.saw.map((x) => x.user_id)} size={40} /><p>{it.saw.slice(0, 5).map((x) => x.name).join(", ")}{it.saw.length > 5 ? "…" : ""}</p></Part> : null}
            {it.roasted.length ? <Part title={t("Roasted beans")}><ul className="recap-beans">{it.roasted.map((x) => <li key={x.num}><Cap colour={x.colour} size={34} /><span><Link href={`/places/${x.num}`}>{x.name}</Link> {t("is now %{roast}", { roast: beanName(x.colour).toLowerCase() })}</span></li>)}</ul></Part> : null}
          </div>
        )}
        <SinceStart />
      </div>
    </>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="card recap-part"><h3>{title}</h3>{children}</section>;
const Names = ({ list }: { list: { num: number; name: string }[] }) => <ul className="recap-names">{list.map((x) => <li key={x.num}><Link href={`/places/${x.num}`} className="chip">{x.name}</Link></li>)}</ul>;

/** Your usual coffees, and what you've tried, liked and turned down: only what there is; each number opens its list. */
function SinceStart() {
  const { userId } = useAuth();
  const had = useUserVisitStats(userId).data, cafes = useLocationCount().data;
  const { sit, go, home, work } = useUsuals().data ?? {};
  const usuals = ([[sit, "Sitting in"], [go, "To go"], [home, "At home"], [work, "At work"]] as const).filter(([d]) => d);
  // The same lists as the pages behind them, so those open at once.
  const tastes = useTastes(userId, 999).data ?? [], places = useUserFavouriteLocationsList(userId, 999).data?.length ?? 0, not = useUserDislikedLocationsList(userId, 999).data?.length ?? 0;
  const liked = tastes.filter((x) => x.liked).length, disliked = tastes.length - liked;
  if (!had?.totalUniqueDrinks && !had?.totalUniqueLocations && !tastes.length && !places && !not) return null;
  return (
    <section className="recap-all stat-list" aria-labelledby="recap-all">
      <h2 id="recap-all">{t("Since the beginning")}</h2>
      {usuals.length ? <ul className="list list--stack">{usuals.map(([d, when]) => <li key={when}><DrinkRow drink={d} note={t(when)} href={`/drinks/${d!.id}`} /></li>)}</ul> : null}
      <div className="tallies"><section>
        {had?.totalUniqueLocations ? <TallyOf href="/stats/places" icon="location-dot" label={t("Places you've been")} n={had.totalUniqueLocations} total={cafes} of={t("of %{n} places in Coilà", { n: nf(cafes ?? 0) })} /> : null}
        {had?.totalUniqueDrinks ? <TallyOf href="/stats/drinks" icon="coffee-cup" label={t("Coffees you've had")} n={had.totalUniqueDrinks} of={t("different ones")} /> : null}
        {liked ? <Tally href="/stats/favourite-drinks" icon="heart" label={t("Favourite coffees")} n={liked} /> : null}
        {places ? <Tally href="/stats/favourite-places" icon="heart" label={t("Favourite places")} n={places} /> : null}
        {disliked ? <Tally href="/stats/disliked-drinks" icon="face-meh" label={t("Coffees you don't like")} n={disliked} /> : null}
        {not ? <Tally href="/stats/disliked-places" icon="face-meh" label={t("Disliked places")} n={not} /> : null}
      </section></div>
      {liked || places ? null : <p className="muted center">{t("Heart a coffee or a café and it's kept here.")}</p>}
    </section>
  );
}
