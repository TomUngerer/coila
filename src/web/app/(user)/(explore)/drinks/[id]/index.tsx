import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAttributeByIds } from "@/api/attributes/attributes";
import { useDrink } from "@/api/drinks";
import { useMatesLike, useSetTaste, useTastedAt, type MatesLike, type TastedAt } from "@/api/tastes";
import { ago } from "../../../../../ui/ago";
import { useVisitListByDrink } from "@/api/visits/visits_by_drink";
import { LOCATION_HOME_ID, LOCATION_WORK_ID } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, Screen, useLocalSearchParams } from "../../../../../router";
import EditWaiting from "../../../../../ui/EditWaiting";
import StackList from "../../../../../ui/StackList";
import Avatar from "../../../../../ui/Avatar";
import AvatarGroup from "../../../../../ui/AvatarGroup";
import { inShort } from "../../../../../ui/inShort";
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
import Sheet from "../../../../../ui/Sheet";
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
  const places = useTastedAt(num), mates = useMatesLike(num);
  const usual = useUsuals();
  const labels = useAttributeByIds((drink?.attributes ?? []) as any); // asked for here, so they don't push the page down
  const queryClient = useQueryClient();
  // Checked in somewhere: log this drink there in one tap. Otherwise check in first, with it already chosen.
  const { data: current, isPending: looking } = useUserVisitCurrent(userId);
  const { log, isPending: logging } = useLogDrink();
  // At a café, asked first: which cup it was in counts for your usuals, and on Today.
  const [asking, setAsking] = useState(false);
  const have = (name: string, to_go?: boolean) => {
    if (current?.id) {
      if (to_go === undefined && hasPage(Number(current.location?.id))) return setAsking(true);
      setAsking(false);
      return log(current, { id: num, name, to_go: !!to_go });
    }
    queryClient.setQueryData(["selected", "location"], null);
    queryClient.setQueryData(["selected", "having"], { id: num, name });
    router.push("/check-in/place");
  };

  if (isError) return <><Screen options={{ title: "Coffee" }} /><div className="page"><Empty page title={t("This coffee doesn't exist any more.")} action={<Link href="/explore" className="btn btn--small">{t("Explore coffees")}</Link>} /></div></>;

  const people = new Set(logs.map((l: any) => l.visit?.user?.user_id)).size;
  const mine = logs.filter((l: any) => l.visit?.user?.user_id === userId);
  const seen = new Set<string>();
  // Your own are in “Where you've had it”: the numbers and the latest ones are for when others have it too.
  const others = logs.some((l: any) => l.visit?.user && l.visit.user.user_id !== userId);
  const recent = logs.filter((l: any) => l.visit?.user?.user_id !== userId).filter((l: any) => ![LOCATION_HOME_ID, LOCATION_WORK_ID].includes(Number(l.visit?.location?.id))).filter((l: any) => {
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
              {drink.type?.name ? <span>{[drink.type.name, inShort(drink.name)].filter(Boolean).join(" · ")}</span> : null}
            </p>
            <EditWaiting kind="drink" num={num} />
          </header>
          <Sheet open={asking} onClose={() => setAsking(false)} title={t("Sitting in or to go?")}>
            <div className="today-row sit-go-ask">
              <BigButton tone="tint" onClick={() => have(drink.name, false)}><Icon name="coffee-cup" size={20} /> {t("Sitting in")}</BigButton>
              <BigButton tone="tint" onClick={() => have(drink.name, true)}><Icon name="takeaway" size={22} /> {t("To go")}</BigButton>
            </div>
          </Sheet>
          <Recipe name={drink.name} />

          {coming(asked, logged, places, mates, usual, labels) ? <SkBelow rows /> : <>
          {drink.attributes?.length ? <Amenities ids={drink.attributes as any} /> : null}
          <div className="split split--drink">
            <aside><HadAt drink={num} places={places.data ?? []} /></aside>
            {mates.data?.length || others ? <div className="stack">
              {mates.data?.length ? <MatesLikeIt places={mates.data} /> : null}
              {others ? (
                <Stats items={[
                  { icon: <Icon name="calendar-check" />, label: getString("drink.total_logs"), value: logs.length },
                  { icon: <Icon name="users" />, label: getString("drink.unique_logs"), value: people },
                  { icon: userId ? <Avatar userId={userId} size={36} /> : null, label: getString("drink.your_logs"), value: mine.length },
                ]} />
              ) : null}
              {recent.length ? (
                <Card title={getString("drink.recent_activities.title")}>
                  <ul className="list list--divided">{recent.map((l: any) => <Activity key={l.id} log={l} />)}</ul>
                </Card>
              ) : null}
            </div> : null}
          </div>
          <Regular drink={num} />
          </>}
          {/* Reading comes first; this stays in reach above the menu. */}
          <div className="flow-foot step-foot invite-foot">
            <BigButton loading={logging} disabled={looking} sub={t(current?.id || looking ? "log it" : "check in and log it")} onClick={() => have(drink.name)}>
              {t("Having one now?")}
            </BigButton>
          </div>
        </div>
      )}
    </>
  );
}

const WHEN = [["home", "house", "At home"], ["sit", "coffee-cup", "Sitting in"], ["go", "takeaway", "To go"]] as const;

/**
 * Is it your usual at home, sitting in or to go? One coffee for each. What you log most counts without saying so; choosing
 * another replaces it, and tapping one that's pressed in takes it off.
 */
function Regular({ drink }: { drink: number }) {
  const { data } = useUsuals();
  const set = useSetRegular();
  const pick = async (when: When, on: boolean) => {
    haptic("tick");
    try { await set.mutateAsync({ when, drink: on ? null : drink }); }
    catch (e) { toast(friendlyError(e as Error, t("Couldn't save. Try again.")), "error"); }
  };
  return (
    <Card className="regular" title={t("Is it your usual?")}>
      <p className="muted regular-how">{t("Tap when you usually have this one. It comes first when you log a coffee.")}</p>
      <div className="regular-picks" role="group" aria-label={t("Is it your usual?")}>
        {WHEN.map(([when, icon, label]) => {
          const now = data?.[when], on = !!now && Number(now.id) === drink, chose = data?.chosen?.[when] === drink;
          return (
            <button key={when} type="button" className="regular-pick" aria-pressed={on} disabled={set.isPending} onClick={() => pick(when, on)}>
              <span className="regular-round" data-icon={icon}><Icon name={icon} size={icon === "coffee-cup" ? 28 : 24} /></span>
              <b>{t(label)}</b>
              <small>{chose ? t("your usual") : on ? t("you have it most") : now ? t("instead of %{name}", { name: now.name }) : t("tap to choose")}</small>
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

/** The cafés where your mates like it, and who: the best answer to "where should I have one?". */
function MatesLikeIt({ places }: { places: MatesLike[] }) {
  return (
    <Card className="had-at" title={t("Where your friends like it")}>
      <StackList items={places} row={(x) => (
        <Row
          press="main" onClick={() => router.push(`/places/${x.id}`)}
          media={<span className="item-media item-media--tile"><Icon name={placeIcon(x.location.type?.name)} size={18} /></span>}
          title={placeName(x.location)}
          sub={x.users.length > 2 ? `${x.users[0].username}, ${x.users[1].username} +${x.users.length - 2}` : x.users.map((u) => u.username).join(", ")}
          end={<AvatarGroup userIds={x.users.map((u) => u.user_id)} size={30} max={3} />}
        />
      )} />
    </Card>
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
