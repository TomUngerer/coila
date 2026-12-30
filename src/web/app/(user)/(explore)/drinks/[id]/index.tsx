import { useState } from "react";
import { useDrink } from "@/api/drinks";
import { useSetTaste, useTastedAt, type TastedAt } from "@/api/tastes";
import { ago } from "../../../../../ui/ago";
import { useVisitListByDrink } from "@/api/visits/visits_by_drink";
import { LOCATION_HOME_ID, LOCATION_WORK_ID } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, Screen, useLocalSearchParams } from "../../../../../router";
import EditWaiting from "../../../../../ui/EditWaiting";
import StackList from "../../../../../ui/StackList";
import Avatar from "../../../../../ui/Avatar";
import Icon from "../../../../../ui/Icon";
import { Activity, Amenities, Card, DetailTop, Stats } from "../../../../../ui/detail";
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
import { useSetRegular, useUsuals, type When } from "@/api/visits/usuals";
import BigButton from "../../../../../ui/BigButton";
import { Row } from "../../../../../ui/rows";
import { useLogDrink } from "../../../../../ui/useLogDrink";

/** A coffee: what's in it, where you've had it and who drinks it. */
export default function DrinkPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const num = Number(id);
  const { userId } = useAuth();
  const { getString } = useStrings();
  const asked = useDrink(num), { isError } = asked;
  const listed = useListedDrink(num);
  const drink: typeof asked.data = asked.data ?? listed;
  const logged = useVisitListByDrink(num), logs = logged.data ?? [];
  const places = useTastedAt(num);
  const usual = useUsuals();
  // Checked in somewhere: log this drink there in one tap.
  const { data: current } = useUserVisitCurrent(userId);
  const { log, isPending: logging } = useLogDrink();

  if (isError) return <><Screen options={{ title: "Coffee" }} /><div className="page"><Empty title={t("This coffee doesn't exist any more.")} action={<Link href="/explore" className="btn btn--small">{t("Explore coffees")}</Link>} /></div></>;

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
      <DetailTop />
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
            <BigButton className="place-go" loading={logging} sub={t("log it")} onClick={() => log(current, { id: num, name: drink.name })}>
              {t("Having one now?")}
            </BigButton>
          ) : null}
          <Recipe name={drink.name} />

          {coming(asked, logged, places, usual) ? <SkBelow rows /> : <>
          <Regular drink={num} />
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

const WHEN = [["home", "house", "At home"], ["sit", "coffee-cup", "Sitting in"], ["go", "takeaway", "To go"]] as const;

/** Make it your regular at home, sitting in or to go: one coffee for each, so it replaces the one under the button. Tapped again, it's off. */
function Regular({ drink }: { drink: number }) {
  const { data } = useUsuals();
  const set = useSetRegular();
  const pick = async (when: When, on: boolean) => {
    haptic("tick");
    try { await set.mutateAsync({ when, drink: on ? null : drink }); }
    catch (e) { toast(friendlyError(e as Error, t("Couldn't save. Try again.")), "error"); }
  };
  return (
    <Card className="regular" title={t("Your regular")}>
      <div className="regular-picks" role="group" aria-label={t("Your regular")}>
        {WHEN.map(([when, icon, label]) => {
          const on = data?.chosen?.[when] === drink, now = data?.[when];
          return (
            <button key={when} type="button" className="regular-pick" aria-pressed={on} disabled={set.isPending} onClick={() => pick(when, on)}>
              <span className="regular-round"><Icon name={icon} size={24} /></span>
              <b>{t(label)}</b>
              <small>{on ? t("this one") : now ? now.name : t("none yet")}</small>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/** A round button that stays pressed in while it's on. Choosing it plays its move, as on a café's page: the heart bursts, the face shakes its head. */
function TasteButton({ icon, tone, label, on, onClick }: { icon: string; tone: "red" | "tint"; label: string; on: boolean; onClick: () => void }) {
  const [tapped, setTapped] = useState(false); // not for one already chosen when the page opens
  return <button type="button" className="icon-btn" data-tone={tone} data-pop={(on && tapped) || undefined} aria-pressed={on} aria-label={label} title={label} onClick={() => { setTapped(true); onClick(); }}><Icon name={icon} size={18} /></button>;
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
                  <TasteButton icon="heart" tone="red" label={t("Like")} on={x.liked === true} onClick={() => set(x, true)} />
                  <TasteButton icon="face-meh" tone="tint" label={t("Not for me")} on={x.liked === false} onClick={() => set(x, false)} />
                </span>
              )}
            />
          );
        }} />
      ) : <p className="muted">{t("Nowhere yet. Once you've logged one, say here if you liked it.")}</p>}
    </Card>
  );
}
