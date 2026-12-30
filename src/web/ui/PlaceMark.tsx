import { useIsLocationBeen } from "@/api/been/locations";
import { useMeDislikedLocationsList } from "@/api/dislikes/locations";
import { useMeFavouriteLocationsList } from "@/api/favourites/locations";
import { useUserVisitStats } from "@/api/visits/visit_stats";
import { useAuth } from "@/providers/AuthProvider";
import Icon from "./Icon";
import { t } from "./i18n";

/** One mark at most: a heart if you like it, the flat face if it's not for you, else a tick if you've been there or had it. */
function Mark({ liked, disliked, done }: { liked?: boolean; disliked?: boolean; done?: string | false }) {
  if (liked) return <Icon name="heart" className="place-mark place-mark--liked" label={t("Like")} />;
  if (disliked) return <Icon name="face-meh" className="place-mark place-mark--not" label={t("Not for me")} />;
  if (done) return <Icon name="check" className="place-mark" label={done} />;
  return null;
}

/** After a bar's name. `tick={false}` where you've obviously been (the Calendar). */
export default function PlaceMark({ id, tick = true }: { id: number; tick?: boolean }) {
  const { data: liked } = useMeFavouriteLocationsList();
  const { data: disliked } = useMeDislikedLocationsList();
  const { isBeen, hasVisited } = useIsLocationBeen(id);
  return <Mark liked={liked?.includes(id)} disliked={disliked?.includes(id)} done={tick && (isBeen || hasVisited) && t("You've been here")} />;
}

/** After a coffee's name: had or not. Liking one is about a café's (api/tastes), so it isn't said here. */
export function DrinkMark({ id }: { id: number }) {
  const { userId } = useAuth();
  const { data: stats } = useUserVisitStats(userId);
  return <Mark done={stats?.consumedDrinkIds.some((d) => Number(d) === id) && t("You've had it")} />;
}
