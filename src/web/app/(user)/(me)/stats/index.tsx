import { useUserDislikedLocationsList } from "@/api/dislikes/locations";
import { useTastes } from "@/api/tastes";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import { useLocation, useLocationCount } from "@/api/locations";
import { useUsuals } from "@/api/visits/usuals";
import { useUserVisitStats } from "@/api/visits/visit_stats";
import { useAuth } from "@/providers/AuthProvider";
import { Tally, TallyOf } from "../../../../ui/Tally";
import { coming } from "../../../../ui/coming";
import { t, nf } from "../../../../ui/i18n";
import { hasPage } from "../../../../ui/placePage";
import { DrinkRow, LocationRow } from "../../../../ui/rows";
import { Loading } from "../../../../ui/State";

/** What you usually have and where, then how many coffees and places you've tried, liked and disliked; each number opens its list. */
export default function Stats() {
  const { userId } = useAuth();
  const stats = useUserVisitStats(userId), had = stats.data;
  const usual = useUsuals();
  // The café you go to most, once it's more than a one-off.
  const top = had?.visitedLocations.find((l) => hasPage(l.id) && l.count > 1);
  const best = useLocation(top?.id ?? null);
  const placeCount = useLocationCount().data;
  // The same lists as the pages behind them, so those open at once.
  const tastes = useTastes(userId, 999).data;
  const likedPlaces = useUserFavouriteLocationsList(userId, 999).data, dislikedPlaces = useUserDislikedLocationsList(userId, 999).data;
  if (coming(stats, usual, best)) return <Loading />;
  const { sit, go, home, work } = usual.data ?? {};
  const usuals = ([[sit, "Sitting in"], [go, "To go"], [home, "At home"], [work, "At work"]] as const).filter(([d]) => d);
  return (
    <div className="page page--wide">
      <section className="habits picker stat-list">
        <h2>{t("Your usuals")}</h2>
        {usuals.length || best.data ? (
          <ul className="list list--stack">
            {usuals.map(([d, when]) => <li key={when}><DrinkRow drink={d} note={t(when)} href={`/drinks/${d!.id}`} /></li>)}
            {best.data ? <li><LocationRow location={best.data} note={t("Your café: %{n} visits", { n: nf(top!.count) })} href={`/places/${best.data.id}`} /></li> : null}
          </ul>
        ) : <p className="muted">{t("Have the same coffee twice, or go back to a café, and it shows up here.")}</p>}
      </section>
      <div className="grid grid--2 tallies">
        <section>
          <h2>{t("Coffees")}</h2>
          <TallyOf href="/stats/drinks" icon="coffee-cup" label={t("Coffees you've had")} n={had?.totalUniqueDrinks} of={t("different ones")} />
          <Tally href="/stats/favourite-drinks" icon="heart" label={t("Favourite coffees")} n={tastes?.filter((x) => x.liked).length} />
          <Tally href="/stats/disliked-drinks" icon="face-meh" label={t("Coffees you don't like")} n={tastes?.filter((x) => !x.liked).length} />
        </section>
        <section>
          <h2>{t("Places")}</h2>
          <TallyOf href="/stats/places" icon="location-dot" label={t("Places you've been")} n={had?.totalUniqueLocations} total={placeCount} of={t("of %{n} places in Coilà", { n: nf(placeCount ?? 0) })} />
          <Tally href="/stats/favourite-places" icon="heart" label={t("Favourite places")} n={likedPlaces?.length} />
          <Tally href="/stats/disliked-places" icon="face-meh" label={t("Disliked places")} n={dislikedPlaces?.length} />
        </section>
      </div>
    </div>
  );
}
