import { useQueryClient } from "@tanstack/react-query";
import { useInsertUserVisit } from "@/api/visits";
import { keepBean } from "./beans";
import { plansShown, useJoin, useLeaveOuting, useOutings, type Asked, type Plan } from "@/api/outings";
import { calculateExpireTime } from "@/helpers/calculateExpireTime";
import { useAuth } from "@/providers/AuthProvider";
import { Link, router } from "../router";
import BigButton from "./BigButton";
import Icon from "./Icon";
import { friendlyError } from "./errors";
import { mapsUrl } from "./mapsUrl";
import PressLink from "./PressLink";
import { t } from "./i18n";
import { names } from "./names";
import { toast } from "./toast";

/** On Today: where you're going, and who wants you out. `visit`: the one you're on. */
export default function Outings({ visit }: { visit: any }) {
  const { data } = useOutings();
  const plans = plansShown(data?.plans, visit?.location?.id);
  if (!plans.length) return null;
  return <>{plans.map((p) => <Card key={p.host_id} p={p} visit={visit} />)}</>;
}

function Card({ p, visit }: { p: Plan; visit: any }) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const join = useJoin(), leave = useLeaveOuting(), insert = useInsertUserVisit();
  const busy = join.isPending || leave.isPending || insert.isPending;
  const attempt = async (run: () => Promise<unknown>) => {
    try { await run(); } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); }
  };
  const mates = p.mates ?? [];
  // A slip of the thumb: the card can come straight back.
  const no = () => attempt(async () => {
    await leave.mutateAsync({ hostId: p.host_id });
    toast(p.place.name, "info", { label: t(p.going ? "You're not going" : "Invitation declined"), action: { label: t("Undo"), run: () => attempt(() => leave.mutateAsync({ hostId: p.host_id, undo: true })) } });
  });
  // Checked in with them, and with whoever was with you at the last bar. `pick`: then who else is there, their mates picked to start with.
  const arrive = (pick = false) => attempt(async () => {
    const now = new Date();
    const along = [...new Set([p.host_id, ...((visit?.attendees ?? []) as string[])])];
    const { id, bean } = await insert.mutateAsync({ timestamp: now, location_id: p.place.id, expires: calculateExpireTime(now), is_private_session: !!visit?.is_private, attendee_ids: along, user_id: userId });
    keepBean(id, bean);
    // What "cancel check-in" undoes (ui/Step.tsx).
    queryClient.setQueryData<string[]>(["selected", "started"], (ids) => [...(ids ?? []), id]);
    if (!pick) return router.push("/check-in/drink");
    queryClient.setQueryData(["selected", "users"], [...new Set([...along, ...mates])]);
    router.push("/check-in/people");
  });
  const { latitude: lat, longitude: lng } = p.place;
  // Checked in already: one row, so your coffee stays in sight on a small phone.
  if (visit) return (
    <section className="outing outing--row" aria-label={p.place.name}>
      <p>
        {p.going ? t("On the way to") : <><Link href={`/@${p.host}`}>@{p.host}</Link> {t("asked you to join them at")}</>}
        <Link href={`/places/${p.place.id}`} className="outing-place">{p.place.name}</Link>
      </p>
      <BigButton tone="tint" loading={join.isPending || insert.isPending} disabled={busy} onClick={() => (p.going ? arrive() : attempt(() => join.mutateAsync(p.host_id)))}>{t(p.going ? "I'm there" : "I'm coming")}</BigButton>
      <button type="button" className="icon-btn" disabled={busy} aria-label={t(p.going ? "not going" : "not today")} onClick={no}><Icon name="xmark" size={18} /></button>
    </section>
  );
  return (
    <section className="outing" aria-label={p.place.name}>
      <p>
        {p.going ? t("On the way to") : <><Link href={`/@${p.host}`}>@{p.host}</Link> {t("asked you to join them at")}</>}
        <Link href={`/places/${p.place.id}`} className="outing-place">{p.place.name}</Link>
        {p.going ? <small>{mates.length ? <>{t("with")} <button type="button" className="link outing-mates" disabled={busy} onClick={() => arrive(true)}>{t("@%{name} and their friends", { name: p.host })}</button></> : t("with @%{name}", { name: p.host })}{p.moved ? ` · ${t("they moved here")}` : ""}</small> : null}
      </p>
      <div className="today-row">
        {p.going ? <BigButton tone="tint" loading={insert.isPending} disabled={busy} onClick={() => arrive()}>{t("I'm there")}</BigButton>
          : <BigButton tone="tint" loading={join.isPending} disabled={busy} onClick={() => attempt(() => join.mutateAsync(p.host_id))}>{t("I'm coming")}</BigButton>}
        {lat != null && lng != null ? <PressLink className="outing-map" href={mapsUrl(p.place.name, lat, lng)} target="_blank" rel="noreferrer" aria-label={t("Open in a map")}><Icon name="map-location-dot" size={20} /></PressLink> : null}
      </div>
      <button type="button" className="step-cancel" disabled={busy} onClick={no}>{t(p.going ? "not going" : "not today")}</button>
    </section>
  );
}

/** In the link to ask someone out, under its words: who's on the way to you, who's been told, and who can't. `out`: you're in a café, so "joining you" says where. */
export function AskedOut({ asked, out }: { asked: Asked[]; out: boolean }) {
  const going = asked.filter((x) => x.going), told = asked.filter((x) => !x.going && !x.no), no = asked.filter((x) => x.no && !x.cleared);
  const where = out ? null : going[0]?.where;
  return (
    <>
      {going.length ? <small data-going><Icon name="person-walking" size={14} />{where ? t(going.length > 1 ? "%{who} are joining you at %{place}!" : "%{who} is joining you at %{place}!", { who: names(going), place: where })
        : t(going.length > 1 ? "%{who} are joining you!" : "%{who} is joining you!", { who: names(going) })}</small> : null}
      {told.length ? <small><Icon name="check" size={12} />{t(told.length > 1 ? "%{who} have been told" : "%{who} has been told", { who: names(told) })}</small> : null}
      {no.length ? <small><Icon name="xmark" size={12} />{t(no.length > 1 ? "%{who} can't come today" : "%{who} can't make it today", { who: names(no) })}</small> : null}
    </>
  );
}
