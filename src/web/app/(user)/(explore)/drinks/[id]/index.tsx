import { useQueryClient } from "@tanstack/react-query";
import { useDrink } from "@/api/drinks";
import { useSetTaste, useTastedAt, type TastedAt } from "@/api/tastes";
import { ago } from "../../../../../ui/ago";
import { useVisitListByDrink } from "@/api/visits/visits_by_drink";
import { useEditsLive } from "@/api/caps";
import { LOCATION_HOME_ID, LOCATION_WORK_ID } from "@/constants/Data";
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
import { Empty, Loading } from "../../../../../ui/State";
import { hasPage, placeName } from "../../../../../ui/placePage";
import { placeIcon } from "../../../../../ui/placeIcon";
import Recipe from "../../../../../ui/Recipe";
import { friendlyError } from "../../../../../ui/errors";
import { haptic } from "../../../../../ui/haptics";
import { toast } from "../../../../../ui/toast";
import { t } from "../../../../../ui/i18n";
import { useUserVisitCurrent } from "@/api/visits";
import BigButton from "../../../../../ui/BigButton";
import { Row } from "../../../../../ui/rows";
import { useLogDrink } from "../../../../../ui/useLogDrink";

/** A coffee: what's in it, where you've had it and who drinks it. */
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
  const places = useTastedAt(num);
  const { data: live } = useEditsLive();
  const canEdit = useCanEdit();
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
  const recent = logs.filter((l: any) => ![LOCATION_HOME_ID, LOCATION_WORK_ID].includes(Number(l.visit?.location?.id))).filter((l: any) => {
    const u = l.visit?.user?.user_id;
    if (seen.has(u)) return false;
    seen.add(u);
    return true;
  }).slice(0, 10);

  return (
    <>
      <Screen options={{ headerShown: false, title: drink?.name ?? t("Coffee") }} />
      <DetailTop
        actions={drink && canEdit ? <HeroAction icon="pen" label={t(live ? "Edit coffee" : "Suggest a change")} onClick={edit} /> : null}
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
            <BigButton className="place-go" loading={logging} sub={t("add this coffee")} onClick={() => log(current, { id: num, name: drink.name })}>
              {t("Having one now?")}
            </BigButton>
          ) : null}
          <Recipe name={drink.name} />

          {coming(asked, logged, places) ? <SkBelow rows /> : <>
          {logs.length ? (
            <Stats items={[
              { icon: <Icon name="calendar-check" />, label: getString("drink.total_logs"), value: logs.length },
              { icon: <Icon name="users" />, label: getString("drink.unique_logs"), value: people },
              { icon: userId ? <Avatar userId={userId} size={36} /> : null, label: getString("drink.your_logs"), value: mine.length },
            ]} />
          ) : null}
          <div className="split split--drink">
            <aside><HadAt drink={num} places={places.data ?? []} /></aside>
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

/** Where you've had it, and whether you liked it there: a flat white isn't good or bad, one café's is. */
function HadAt({ drink, places }: { drink: number; places: TastedAt[] }) {
  const taste = useSetTaste(drink);
  const set = (x: TastedAt, liked: boolean) => {
    haptic("tick");
    taste.mutate({ place: x.id, liked: x.liked === liked ? null : liked }, { onError: (e) => toast(friendlyError(e as Error, t("Couldn't save. Try again.")), "error") });
  };
  return (
    <Card className="had-at" title={t("Where you've had it")}>
      {places.length ? (
        <StackList items={places} row={(x) => {
          const name = placeName(x.location), page = hasPage(x.id);
          return (
            <Row
              press="main" onClick={page ? () => router.push(`/places/${x.id}`) : undefined}
              media={<span className="item-media item-media--tile"><Icon name={page ? placeIcon(x.location.type?.name) : "house"} size={18} /></span>}
              title={name}
              sub={[x.times ? t(x.times === 1 ? "once" : "%{n} times", { n: x.times }) : null, x.last ? ago(x.last) : null].filter(Boolean).join(" · ") || undefined}
              end={(
                <span className="taste" role="group" aria-label={name}>
                  <button type="button" className="icon-btn" data-tone="red" aria-pressed={x.liked === true} aria-label={t("Like")} title={t("Like")} onClick={() => set(x, true)}><Icon name="heart" size={18} /></button>
                  <button type="button" className="icon-btn" data-tone="tint" aria-pressed={x.liked === false} aria-label={t("Not for me")} title={t("Not for me")} onClick={() => set(x, false)}><Icon name="face-meh" size={18} /></button>
                </span>
              )}
            />
          );
        }} />
      ) : <p className="muted">{t("Nowhere yet. Once you've logged one, say here if you liked it.")}</p>}
    </Card>
  );
}
