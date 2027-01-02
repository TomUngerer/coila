import PlaceMap from "../../../../../ui/PlaceMap";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "@/api/locations";
import { useLocationOpeningHours } from "@/api/locations/location_hours";
import { useNearbyLocationsByLocation } from "@/api/locations/nearby_locations";
import { usePlaceTotals, useVisitListByLocation } from "@/api/visits/visits_by_location";
import { useUserVisitCurrent } from "@/api/visits";
import { useIsLocationFavourited, useToggleUserFavouriteLocation } from "@/api/favourites/locations";
import { useIsLocationDisliked, useToggleUserDislikedLocation } from "@/api/dislikes/locations";
import { useIsLocationBeen, useToggleUserBeenLocation } from "@/api/been/locations";
import { useCaps, useEditsLive } from "@/api/caps";
import formatOpeningDays from "@/helpers/formatOpeningDays";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, Screen, useLocalSearchParams } from "../../../../../router";
import { useCanEdit } from "../../../../../ui/editing";
import EditWaiting from "../../../../../ui/EditWaiting";
import Avatar from "../../../../../ui/Avatar";
import BigButton from "../../../../../ui/BigButton";
import Icon from "../../../../../ui/Icon";
import { PlaceBean } from "../../../../../ui/CapPile";
import { Amenities, Card, DetailTop, HeroAction, Stats } from "../../../../../ui/detail";
import OpenStatus from "../../../../../ui/OpenStatus";
import { time } from "../../../../../ui/time";
import { mapsUrl } from "../../../../../ui/mapsUrl";
import PressButton from "../../../../../ui/PressButton";
import PressLink from "../../../../../ui/PressLink";
import { ActivityRow, LocationRow } from "../../../../../ui/rows";
import { useListedPlace } from "../../../../../ui/known";
import { SkBelow, SkButtons } from "../../../../../ui/Skeleton";
import { coming } from "../../../../../ui/coming";
import { Empty, Loading, Section } from "../../../../../ui/State";
import { toast } from "../../../../../ui/toast";
import { t } from "../../../../../ui/i18n";
import { hasPage } from "../../../../../ui/placePage";


/** A place: where it is, when it's open, what people drink there. */
export default function LocationPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const num = Number(id);
  const { userId } = useAuth();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const asked = useLocation(num), { isError } = asked;
  const listed = useListedPlace(num);
  const location: typeof asked.data = asked.data ?? listed;
  const { data: visits = [] } = useVisitListByLocation(num);
  const totalled = usePlaceTotals(num), totals = totalled.data;
  // The parts further down ask for these themselves. Asked for here too, they come with the place instead of after it, and nothing jumps.
  const opening = useLocationOpeningHours(num);
  useNearbyLocationsByLocation(num, 5);
  const beans = useCaps(userId ?? "");
  const { isFavourited, isLoading: favBusy } = useIsLocationFavourited(num);
  const { isDisliked, isLoading: disBusy } = useIsLocationDisliked(num);
  const { data: live } = useEditsLive();
  const canEdit = useCanEdit();
  const visit = useUserVisitCurrent(userId), current = visit.data;
  const hereNow = current?.location && String(current.location.id) === String(num);
  const fav = useToggleUserFavouriteLocation();
  const dis = useToggleUserDislikedLocation();
  const { isBeen, hasVisited } = useIsLocationBeen(num);
  const been = useToggleUserBeenLocation();

  if (isError || !hasPage(num)) return <><Screen options={{ title: t("Place") }} /><div className="page"><Empty page title={t("This place doesn't exist any more.")} action={<Link href="/explore?tab=places" className="btn btn--small">{t("Explore places")}</Link>} /></div></>;

  const checkIn = () => {
    queryClient.setQueryData(["selected", "date"], new Date().toString());
    queryClient.setQueryData(["selected", "location"], { id: location!.id, name: location!.name });
    queryClient.setQueryData(["selected", "users"], []);
    queryClient.setQueryData(["selected", "visit_drinks"], []);
    router.push("/check-in/place");
  };
  const edit = () => {
    router.push(`/places/${id}/edit`);
  };
  const copyWifi = async () => {
    try {
      await navigator.clipboard.writeText(location!.wifi ?? "");
      toast(t("Wifi password copied"));
    } catch {
      toast(`${t("Couldn't copy. The password is")} ${location!.wifi}`);
    }
  };
  const waiting = coming(asked, totalled, opening, beans);
  // Visits, not drinks: four coffees in one afternoon is one visit.
  const mine = new Set(visits.filter((v: any) => v.visit?.user?.user_id === userId).map((v: any) => v.visit?.id)).size;
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);

  // Beside the big button.
  const map = location && lat && lng ? <PressLink className="link-tile" href={mapsUrl(location.name, lat, lng)} target="_blank" rel="noreferrer" aria-label={t("Open in a map")}><Icon name="map-location-dot" size={20} /></PressLink> : null;
  return (
    <>
      <Screen options={{ headerShown: false, title: location?.name ?? t("Place") }} />
      <DetailTop
        picture
        media={Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? <PlaceMap lat={lat} lng={lng} label={location?.name ?? "the place"} /> : undefined}
        actions={location ? (
          <>
            <HeroAction icon="heart" text={t("Like")} label={t(isFavourited ? "Remove from favourites" : "Add to favourites")} pressed={isFavourited} tone="red" gone={isDisliked && !isFavourited} disabled={favBusy} onClick={() => { if (!fav.isPending) fav.mutate({ locationId: num, isFavourite: isFavourited } as any); }} />
            <HeroAction icon="face-meh" text={t("Not for me")} label={t(isDisliked ? "Undo not for me" : "Not for me")} pressed={isDisliked} tone="tint" gone={isFavourited} disabled={disBusy} onClick={() => { if (!dis.isPending) dis.mutate({ locationId: num, isDisliked }); }} />
            {canEdit ? <HeroAction icon="pen" label={t(live ? "Edit place" : "Suggest a change")} onClick={edit} /> : null}
          </>
        ) : null}
      />
      {!location ? <Loading /> : (
        <div className="page page--wide place picker slab">
          <header className="place-head">
            <h1 className="me-name">{location.name}</h1>
            {location.type?.name ? <p className="place-kind"><span>{location.type.name}</span></p> : null}
            {hereNow ? <p className="here-now" id="here-now"><Icon name="location-dot" size={14} /> {t("You're here")}</p> : null}
            {location.address ? <p className="me-user">{[location.address, [location.postcode, location.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</p> : null}
            {/* A line kept for it while it loads, so what's below never moves. */}
            {waiting || opening.data?.length ? <p className="me-facts place-hours"><OpenStatus locationId={num} /></p> : null}
            <EditWaiting kind="place" num={num} />
          </header>
          {waiting ? <SkBelow /> : <>
          <Amenities ids={location.attributes ?? []} links={[
            location.website ? <PressLink className="link-tile" href={location.website} target="_blank" rel="noreferrer" aria-label={t("Website")}><Icon name="globe" size={20} /></PressLink> : null,
            location.instagram ? <PressLink className="link-tile" href={`https://instagram.com/${location.instagram}`} target="_blank" rel="noreferrer" aria-label="Instagram"><Icon name="instagram" brand size={22} /></PressLink> : null,
            (location as any).phone ? <PressLink className="link-tile" href={`tel:${(location as any).phone}`} aria-label={t("Call %{n}", { n: (location as any).phone })}><Icon name="phone" size={19} /></PressLink> : null,
            location.wifi ? <PressButton className="link-tile" onClick={copyWifi} aria-label={`${getString("location.wifi")} ${location.wifi}. ${t("Copy")}`}><Icon name="wifi" size={19} /></PressButton> : null,
          ]}>
            {/* Been here: only once you have. A tick from checking in stays; one made by hand can be taken off. */}
            {!hereNow && (hasVisited || isBeen) ? (
              <button type="button" className="chip chip--been" aria-label={t(hasVisited ? "You've checked in here" : "Untick: not been here")}
                onClick={() => {
                  if (hasVisited) return toast(t("You've checked in here, so this place counts as visited."));
                  if (been.isPending) return;
                  been.mutate({ locationId: num, isBeen: true });
                  // The tick goes with it, so this is the way back.
                  toast(t("Unticked: not been here"), "success", { action: { label: t("Undo"), run: () => been.mutate({ locationId: num, isBeen: false }) } });
                }}><Icon name="check" /> {t("Been here")}</button>
            ) : null}
          </Amenities>

          <div className="split split--place">
            <div className="stack">
              {userId ? <PlaceBean num={num} userId={userId} /> : null}
              {totals?.visits || mine ? (
                <Stats items={[
                  { icon: <Icon name="calendar-check" />, label: getString("location.total_visits"), value: totals?.visits ?? 0 },
                  { icon: <Icon name="users" />, label: getString("location.unique_visitors"), value: totals?.visitors ?? 0 },
                  { icon: userId ? <Avatar userId={userId} size={36} /> : null, label: getString("location.your_visits"), value: mine },
                ]} />
              ) : null}
              <Nearby locationId={num} />
              <Recent visits={visits} />
            </div>
            <aside className="stack">
              <Hours locationId={num} />
            </aside>
          </div>
          </>}
          {/* In reach above the menu, as on a coffee's page. */}
          <div className="flow-foot step-foot invite-foot">
            {/* Already here: coffees are logged on Today, so it's for asking mates over. */}
            {coming(visit) ? <SkButtons /> : (
              <div className="place-top">
                {hereNow
                  ? <BigButton className="place-go" sub={t("Ask your friends to join you")} onClick={() => router.push(`/invite-out?place=${num}`)}>{t("Invite friends here")}</BigButton>
                  : <BigButton className="place-go" sub={t("Start your visit here")} onClick={checkIn}>{getString("location.check_in")}</BigButton>}
                {map}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Hours({ locationId }: { locationId: number }) {
  const { getString } = useStrings();
  const opening = useLocationOpeningHours(locationId as any);
  const rows = byDay(opening.data ?? []);
  if (!rows.length) return null;
  const today = ((new Date().getDay() + 6) % 7) + 1;
  return (
    <Card title={getString("location.opening_hours")}>
      <dl className="hours">
        {rows.map((r) => (
          <div key={r.days.join()} data-today={r.days.includes(today) || undefined}>
            <dt>{formatOpeningDays(r.days, getString)}</dt>
            <dd>{r.times.map(([o, c]) => <span key={o}>{time(o)} – {time(c)}</span>)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/**
 * One row for the days that keep the same hours, with every range of those days in it, morning first: a café
 * shut for lunch shows "Weekdays 08:30 – 13:00 / 15:00 – 19:00" once, not twice, whatever rows it was entered as.
 */
function byDay(hours: { days: number[]; open_time: string; close_time: string }[]) {
  const rows: { days: number[]; times: [string, string][] }[] = [];
  for (let d = 1; d <= 7; d++) {
    const times = hours.filter((h) => h.days.includes(d)).map((h) => [h.open_time, h.close_time] as [string, string])
      .sort((a, b) => a[0].localeCompare(b[0]))
      .filter((x, i, all) => i === 0 || x[0] !== all[i - 1][0] || x[1] !== all[i - 1][1]);
    if (!times.length) continue;
    const key = times.join();
    const same = rows.find((r) => r.times.join() === key);
    if (same) same.days.push(d);
    else rows.push({ days: [d], times });
  }
  return rows;
}

function Nearby({ locationId }: { locationId: number }) {
  const { getString } = useStrings();
  const { data = [] } = useNearbyLocationsByLocation(locationId, 5);
  if (!data.length) return null;
  return (
    <Section title={getString("location.nearby_places")}>
      {/* Replace, not push: hopping café to café, Back still goes straight to where you came from. */}
      <ul className="list list--stack">{(data as any[]).map((l) => <li key={l.id}><LocationRow location={l} press onClick={() => router.replace(`/places/${l.id}`)} /></li>)}</ul>
    </Section>
  );
}

function Recent({ visits }: { visits: any[] }) {
  const { getString } = useStrings();
  // One row a person: their latest visit here, with everything they drank on it (`visits` has a line per drink, newest first).
  const people = new Map<string, any[]>();
  for (const v of visits) {
    const who = String(v.visit?.user?.user_id ?? v.visit?.id);
    const logs = people.get(who);
    if (!logs) people.set(who, [v]);
    else if (logs[0].visit?.id === v.visit?.id) logs.push(v);
  }
  const recent = [...people.values()].slice(0, 8);
  if (!recent.length) return null;
  return (
    <Section title={getString("location.recent_activities.title")}>
      <ul className="list list--stack">{recent.map((logs) => {
          const [v] = logs;
          const to = v.visit?.user ? `/@${v.visit.user.username}` : v.drink ? `/drinks/${v.drink.id}` : null;
          return <li key={v.id}><ActivityRow logs={logs} press onClick={to ? () => router.push(to) : undefined} /></li>;
        })}</ul>
    </Section>
  );
}
