import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDrink } from "@/api/drinks";
import { usePlacesWith } from "@/api/menus";
import { ago } from "../../../../../ui/ago";
import Button from "../../../../../ui/Button";
import { useNearbyLocations } from "@/api/locations/nearby_locations";
import { useVisitListByDrink } from "@/api/visits/visits_by_drink";
import { useIsDrinkFavourited, useToggleUserFavouriteDrink } from "@/api/favourites/drinks";
import { useIsDrinkDisliked, useToggleUserDislikedDrink } from "@/api/dislikes/drinks";
import { useEditsLive } from "@/api/caps";
import { LOCATION_HOME_ID } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, Screen, useLocalSearchParams } from "../../../../../router";
import { useCanEdit } from "../../../../../ui/editing";
import EditWaiting from "../../../../../ui/EditWaiting";
import StackList from "../../../../../ui/StackList";
import Avatar from "../../../../../ui/Avatar";
import Icon from "../../../../../ui/Icon";
import { Activity, Amenities, Card, DetailTop, HeroAction, Stats } from "../../../../../ui/detail";
import { useListedDrink } from "../../../../../ui/known";
import { SkBelow } from "../../../../../ui/Skeleton";
import { coming } from "../../../../../ui/coming";
import { Empty, Loading, Section } from "../../../../../ui/State";
import { placeName } from "../../../../../ui/placePage";
import { t } from "../../../../../ui/i18n";
import { useUserVisitCurrent } from "@/api/visits";
import BigButton from "../../../../../ui/BigButton";
import { LocationRow } from "../../../../../ui/rows";
import { useLogDrink } from "../../../../../ui/useLogDrink";

/** A coffee: what it is, who drinks it, and where. */
export default function DrinkPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const num = Number(id);
  const { userId } = useAuth();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const asked = useDrink(num), { isError } = asked;
  const listed = useListedDrink(num);
  const drink: typeof asked.data = asked.data ?? listed;
  const logged = useVisitListByDrink(num), logs = logged.data ?? [];
  const places = usePlacesWith(num); // for FoundAt, below: asked for here, it comes with the drink instead of after it
  const { isFavourited, isLoading: favBusy } = useIsDrinkFavourited(num);
  const { isDisliked, isLoading: disBusy } = useIsDrinkDisliked(num);
  const { data: live } = useEditsLive();
  const canEdit = useCanEdit();
  const fav = useToggleUserFavouriteDrink();
  const dis = useToggleUserDislikedDrink();
  // Checked in somewhere: log this drink there in one tap.
  const { data: current } = useUserVisitCurrent(userId);
  const { log, isPending: logging } = useLogDrink();

  if (isError) return <><Screen options={{ title: "Coffee" }} /><div className="page"><Empty title={t("This coffee doesn't exist any more.")} action={<Link href="/explore" className="btn btn--small">{t("Explore coffees")}</Link>} /></div></>;
  const edit = () => {
    queryClient.setQueryData(["selected", "drink_type"], drink?.type || null);
    router.push(`/drinks/${id}/edit`);
  };

  const people = new Set(logs.map((l: any) => l.visit?.user?.user_id)).size;
  const mine = logs.filter((l: any) => l.visit?.user?.user_id === userId);
  const seen = new Set<string>();
  const recent = logs.filter((l: any) => l.visit?.location?.id !== LOCATION_HOME_ID).filter((l: any) => {
    const u = l.visit?.user?.user_id;
    if (seen.has(u)) return false;
    seen.add(u);
    return true;
  }).slice(0, 10);

  return (
    <>
      <Screen options={{ headerShown: false, title: drink?.name ?? t("Coffee") }} />
      <DetailTop
        actions={drink ? (
          <>
            <HeroAction icon="heart" text={t("Like")} label={t(isFavourited ? "Remove from favourites" : "Add to favourites")} pressed={isFavourited} tone="red" gone={isDisliked && !isFavourited} disabled={favBusy} onClick={() => { if (!fav.isPending) fav.mutate({ drinkId: num, isFavourite: isFavourited }); }} />
            <HeroAction icon="face-meh" text={t("Not for me")} label={t(isDisliked ? "Undo not for me" : "Not for me")} pressed={isDisliked} tone="tint" gone={isFavourited} disabled={disBusy} onClick={() => { if (!dis.isPending) dis.mutate({ drinkId: num, isDisliked }); }} />
            {canEdit ? <HeroAction icon="pen" label={t(live ? "Edit coffee" : "Suggest a change")} onClick={edit} /> : null}
          </>
        ) : null}
      />
      {!drink ? <Loading /> : (
        <div className="page page--wide place picker slab">
          <header className="place-head">
            <h1 className="me-name">{drink.name}</h1>
            <p className="me-facts">
              {drink.type?.name ? <span>{drink.type.name}</span> : null}
            </p>
            <EditWaiting kind="drink" num={num} />
          </header>
          {current?.id && current.location?.name ? (
            <BigButton className="place-go" loading={logging} sub={placeName(current.location)} onClick={() => log(current, { id: num, name: drink.name })}>
              {t("Add this coffee")}
            </BigButton>
          ) : null}

          {coming(asked, logged, places) ? <SkBelow rows /> : <>
          {logs.length ? (
            <Stats items={[
              { icon: <Icon name="calendar-check" />, label: getString("drink.total_logs"), value: logs.length },
              { icon: <Icon name="users" />, label: getString("drink.unique_logs"), value: people },
              { icon: userId ? <Avatar userId={userId} size={36} /> : null, label: getString("drink.your_logs"), value: mine.length },
            ]} />
          ) : null}
          <div className="split split--drink">
            <aside><FoundAt drink={num} /></aside>
            <div className="stack">
              {drink.attributes?.length ? <Amenities ids={drink.attributes as any} /> : null}
              {recent.length ? (
                <Card title={getString("drink.recent_activities.title")}>
                  <ul className="list list--divided">{recent.map((l: any) => <Activity key={l.id} log={l} />)}</ul>
                </Card>
              ) : null}
            </div>
          </div>
          </>}
        </div>
      )}
    </>
  );
}

/** The places that serve it, nearest first with how far they are; by name when the phone doesn't say where it is. */
function FoundAt({ drink }: { drink: number }) {
  const canEdit = useCanEdit();
  const { data: places = [], isPending } = usePlacesWith(drink);
  const { data: near, isDefault } = useNearbyLocations(Infinity);
  const list = useMemo(() => {
    const far = new Map((near as any[]).map((l) => [l.id, l.distance]));
    return places.map((p) => (isDefault ? p : { ...p, distance: far.get(p.id) })).sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || 0);
  }, [places, near, isDefault]);
  if (isPending || (!list.length && !canEdit)) return null;
  return (
    <Section title={t("Where to find it")}>
      {list.length ? <StackList items={list} row={(p) => <LocationRow location={p} note={p.confirmed_at ? t("Last seen %{when}", { when: ago(p.confirmed_at) }) : undefined} press onClick={() => router.push(`/places/${p.id}`)} />} />
        : <p className="muted">{t("Nobody has said yet. Seen it somewhere?")}</p>}
      {canEdit ? <Button variant="light" className="menu-add" press={() => router.push(`/search/places?includeHome=isFalse&drink=${drink}`)}><Icon name="plus" size={14} /> {t("Add a place")}</Button> : null}
    </Section>
  );
}
