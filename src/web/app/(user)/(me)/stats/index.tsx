import { useUserDislikedDrinksList } from "@/api/dislikes/drinks";
import { useUserDislikedLocationsList } from "@/api/dislikes/locations";
import { useDrinkCount } from "@/api/drinks";
import { useUserFavouriteDrinksList } from "@/api/favourites/drinks";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import { useLocationCount } from "@/api/locations";
import { useUserVisitStats } from "@/api/visits/visit_stats";
import { useAuth } from "@/providers/AuthProvider";
import { Tally, TallyOf } from "../../../../ui/Tally";
import { t, nf } from "../../../../ui/i18n";

/** How many drinks and places you've tried, liked and disliked; each number opens its list. */
export default function Stats() {
  const { userId } = useAuth();
  const { data: had } = useUserVisitStats(userId);
  const drinkCount = useDrinkCount().data, placeCount = useLocationCount().data;
  // The same lists as the pages behind them, so those open at once.
  const likedDrinks = useUserFavouriteDrinksList(userId, 999).data, dislikedDrinks = useUserDislikedDrinksList(userId, 999).data;
  const likedPlaces = useUserFavouriteLocationsList(userId, 999).data, dislikedPlaces = useUserDislikedLocationsList(userId, 999).data;
  return (
    <div className="page page--wide">
      <div className="grid grid--2 tallies">
        <section>
          <h2>{t("Coffees")}</h2>
          <TallyOf href="/stats/drinks" icon="coffee-cup" label={t("Coffees you've had")} n={had?.totalUniqueDrinks} total={drinkCount} of={t("of %{n} coffees in Coilà", { n: nf(drinkCount ?? 0) })} />
          <Tally href="/stats/favourite-drinks" icon="heart" label={t("Favourite coffees")} n={likedDrinks?.length} />
          <Tally href="/stats/disliked-drinks" icon="face-tired" label={t("Coffees you don't like")} n={dislikedDrinks?.length} />
        </section>
        <section>
          <h2>{t("Places")}</h2>
          <TallyOf href="/stats/places" icon="location-dot" label={t("Places you've been")} n={had?.totalUniqueLocations} total={placeCount} of={t("of %{n} places in Coilà", { n: nf(placeCount ?? 0) })} />
          <Tally href="/stats/favourite-places" icon="heart" label={t("Favourite places")} n={likedPlaces?.length} />
          <Tally href="/stats/disliked-places" icon="face-tired" label={t("Disliked places")} n={dislikedPlaces?.length} />
        </section>
      </div>
    </div>
  );
}
