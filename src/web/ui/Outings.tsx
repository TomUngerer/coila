import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useInsertUserVisit } from "@/api/visits";
import { keepBean } from "./beans";
import { plansShown, useCancelAsked, useClearAsked, useInviteOut, useLeaveOuting, useOutings, type Asked, type Plan } from "@/api/outings";
import { calculateExpireTime } from "@/helpers/calculateExpireTime";
import { useAuth } from "@/providers/AuthProvider";
import { Link, router } from "../router";
import { ago } from "./ago";
import AvatarGroup from "./AvatarGroup";
import BigButton from "./BigButton";
import Icon from "./Icon";
import { friendlyError } from "./errors";
import { mapsUrl } from "./mapsUrl";
import { hasPage } from "./placePage";
import { usePlaceLine } from "./placeLine";
import PressLink from "./PressLink";
import { useSayYes } from "./SayYes";
import { at, t } from "./i18n";
import { names } from "./names";
import { toast } from "./toast";

const MAX = 3;
const attempt = async (run: () => Promise<unknown>) => {
  try { await run(); return true; } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); return false; }
};

/** On Today: who's coming to you, where you're going, and who wants you out. `visit`: the one you're on. */
export default function Outings({ visit }: { visit: any }) {
  const { data } = useOutings();
  const [all, setAll] = useState(false);
  const plans = plansShown(data?.plans, visit?.location?.id);
  return (
    <>
      <Guests asked={data?.asked ?? []} visit={visit} />
      {/* The first one in full, the others in a row each, so your cup stays in sight. */}
      {plans.slice(0, all ? undefined : MAX).map((p, i) => <Card key={p.host_id} p={p} visit={visit} row={!!visit || i > 0} />)}
      {plans.length > MAX && !all ? <button type="button" className="step-cancel" onClick={() => setAll(true)}>{t("See all %{n} invitations", { n: plans.length })}</button> : null}
    </>
  );
}

/** Checks you in there. `with_`: who's there for sure. `maybe`: asked about on the next step, picked already. */
function useArrive(visit: any) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const insert = useInsertUserVisit();
  const arrive = (place: number, with_: string[], maybe: string[] = []) => attempt(async () => {
    const now = new Date();
    const { id, bean } = await insert.mutateAsync({ timestamp: now, location_id: place, expires: calculateExpireTime(now), is_private_session: !!visit?.is_private, attendee_ids: with_, user_id: userId });
    keepBean(id, bean);
    void queryClient.invalidateQueries({ queryKey: ["outings"] });
    // What "cancel check-in" undoes (ui/Step.tsx).
    queryClient.setQueryData<string[]>(["selected", "started"], (ids) => [...(ids ?? []), id]);
    const others = maybe.filter((x) => !with_.includes(x));
    if (with_.length && !others.length) return router.push("/check-in/drink");
    queryClient.setQueryData(["selected", "users"], [...new Set([...with_, ...others])]);
    router.push("/check-in/people");
  });
  return { arrive, busy: insert.isPending };
}

function Card({ p, visit, row }: { p: Plan; visit: any; row: boolean }) {
  const leave = useLeaveOuting(), { arrive, busy: arriving } = useArrive(visit), { say, busy: saying, sheet } = useSayYes();
  const line = usePlaceLine();
  const busy = saying || leave.isPending || arriving;
  const host = p.host_name ?? `@${p.host}`;
  // A slip of the thumb: the card can come straight back.
  const no = () => attempt(async () => {
    await leave.mutateAsync({ hostId: p.host_id });
    toast(p.place.name, "info", { label: t(p.going ? "You're not going" : "Maybe next time"), action: { label: t("Undo"), run: () => attempt(() => leave.mutateAsync({ hostId: p.host_id, undo: true })) } });
  });
  // The host only if they're there: otherwise the next step asks who is. So does it for whoever was with you, and their friends.
  const there = () => arrive(p.place.id, p.here ? [p.host_id] : [], [...((visit?.attendees ?? []) as string[]), ...(p.mates ?? [])]);
  const others = p.here ? p.mate_names ?? [] : [];
  const presence = p.here ? (others.length ? t("%{who} are there", { who: names([host, ...others].map((name) => ({ name }))) }) : t("%{who} is there", { who: host }))
    : p.elsewhere ? t("%{who} is %{at} right now", { who: host, at: at(p.elsewhere) }) : p.going ? t("with %{who}", { who: host }) : null;
  const way = line(p.place.id, p.place.address);
  const { latitude: lat, longitude: lng } = p.place;
  const map = lat != null && lng != null ? <PressLink className="outing-map" href={mapsUrl(p.place.name, lat, lng)} target="_blank" rel="noreferrer" aria-label={t("Open in a map")}><Icon name="map-location-dot" size={20} /></PressLink> : null;
  const words = (
    <p>
      {p.going ? t("On the way to") : <><Link href={`/@${p.host}`}>{host}</Link> {t("asked you to join them at")}{row ? null : <> · {ago(p.at)}</>}</>}
      <Link href={`/places/${p.place.id}`} className="outing-place">{p.place.name}</Link>
      {p.from ? <small className="outing-moved">{t("%{who} has changed café. It was %{place}.", { who: host, place: p.from })}</small> : null}
      {presence ? <small>{presence}</small> : null}
      {way ? <small>{way}</small> : null}
      {p.going && visit?.is_private && !p.here ? <small>{t("Your visit is private: %{who} won't be told you're there.", { who: host })}</small> : null}
    </p>
  );
  const main = p.going ? <BigButton tone="tint" loading={arriving} disabled={busy} onClick={there}>{t("I'm there")}</BigButton>
    : <BigButton tone="tint" loading={saying} disabled={busy} onClick={() => say(p.host_id)}>{t("I'm coming")}</BigButton>;
  // Checked in already, or not the first: one row, so your coffee stays in sight on a small phone.
  if (row) return (
    <section className="outing outing--row" data-map={(p.going && !!map) || undefined} aria-label={p.place.name}>
      {words}
      {main}
      {p.going ? map : null}
      <button type="button" className="icon-btn" disabled={busy} aria-label={t(p.going ? "not going" : "not today")} onClick={no}><Icon name="xmark" size={18} /></button>
      {sheet}
    </section>
  );
  return (
    <section className="outing" aria-label={p.place.name}>
      {words}
      <div className="today-row">{main}{map}</div>
      <button type="button" className="step-cancel" disabled={busy} onClick={no}>{t(p.going ? "not going" : "not today")}</button>
      {sheet}
    </section>
  );
}

/** "Leave it" on a check-in: not asked again for that one. */
const LEFT = "coila-not-told";
const leftIt = () => { try { return sessionStorage.getItem(LEFT); } catch { return null; } };

/** For whoever asked friends out: you've moved without telling them, who's there, who's coming, and who isn't after all. */
function Guests({ asked, visit }: { asked: Asked[]; visit: any }) {
  const invite = useInviteOut(), cancel = useCancelAsked(), clear = useClearAsked(), { arrive, busy } = useArrive(visit);
  const [left, setLeft] = useState(leftIt);
  const here = visit ? Number(visit.location.id) : null, real = !!visit && hasPage(visit.location.id);
  // Asked before you checked in somewhere else. Asked since, it's where you're all going next.
  const waiting = visit && left !== visit.id ? asked.filter((x) => !x.no && x.place && x.place !== here && (x.at ?? 0) < new Date(visit.timestamp).getTime()) : [];
  const others = asked.filter((x) => !waiting.includes(x));
  const there = others.filter((x) => x.there && x.place !== here), going = others.filter((x) => x.going), dropped = others.filter((x) => x.dropped && !x.cleared);
  if (!waiting.length && !there.length && !going.length && !dropped.length) return null;
  const leaveIt = () => { try { sessionStorage.setItem(LEFT, visit.id); } catch { /* asked again on the next page */ } setLeft(visit.id); };
  const tell = () => attempt(async () => {
    const ids = waiting.map((x) => x.id);
    if (real) await invite.mutateAsync({ place: here!, userIds: ids }); else await cancel.mutateAsync(ids.filter((id) => !waiting.find((x) => x.id === id)?.there));
    toast(t("Message sent to %{who}", { who: names(waiting) }), "success");
  });
  const forget = (x: Asked) => attempt(async () => {
    await clear.mutateAsync({ userId: x.id });
    toast(x.name, "info", { label: t("Off your list"), action: { label: t("Undo"), run: () => attempt(() => clear.mutateAsync({ userId: x.id, undo: true })) } });
  });
  const line = (all: Asked[], words: string, end?: ReactNode) => <div className="guests-row"><AvatarGroup userIds={all.map((x) => x.id)} size={36} max={2} /><span>{words}</span>{end}</div>;
  const where = going[0]?.place && going[0].place !== here ? going[0].where : null;
  return (
    <section className="outing outing--guests" aria-label={t("Who's coming?")}>
      {waiting.length ? (
        <>
          <p>{t("You're meeting %{who}", { who: names(waiting) })}<Link href={`/places/${waiting[0].place}`} className="outing-place">{waiting[0].where}</Link>
            {real && visit.is_private ? <small>{t("Your visit is private, but the people you invite will still see this place.")}</small> : null}</p>
          <div className="today-row"><BigButton tone="tint" loading={invite.isPending || cancel.isPending} onClick={tell} sub={t("tell %{who}", { who: names(waiting) })}>{t(real ? "We've moved!" : "Call it off")}</BigButton></div>
          <button type="button" className="step-cancel" onClick={leaveIt}>{t("leave it")}</button>
        </>
      ) : null}
      {there.length ? line(there, t(there.length > 1 ? "%{who} are %{at}!" : "%{who} is %{at}!", { who: names(there), at: at(there[0].where ?? "") }),
        <BigButton tone="tint" loading={busy} onClick={() => arrive(there[0].place!, there.filter((x) => x.place === there[0].place).map((x) => x.id))}>{t("Me too")}</BigButton>) : null}
      {going.length ? <Link href="/invite-out">{line(going, where ? t(going.length > 1 ? "%{who} are joining you %{at}!" : "%{who} is joining you %{at}!", { who: names(going), at: at(where) })
        : t(going.length > 1 ? "%{who} are joining you!" : "%{who} is joining you!", { who: names(going) }), <Icon name="person-walking" size={18} />)}</Link> : null}
      {dropped.map((x) => <div key={x.id}>{line([x], t("%{who} isn't coming after all", { who: x.name }), <button type="button" className="icon-btn" disabled={clear.isPending} aria-label={t("Remove %{name}", { name: x.name })} onClick={() => void forget(x)}><Icon name="xmark" size={18} /></button>)}</div>)}
    </section>
  );
}

/** In the link to ask someone out, under its words: who hasn't answered yet, and who can't. Who's coming has a card at the top. */
export function AskedOut({ asked }: { asked: Asked[] }) {
  const told = asked.filter((x) => !x.going && !x.there && !x.no), no = asked.filter((x) => x.no && !x.dropped && !x.cleared);
  return (
    <>
      {told.length ? <small><Icon name="check" size={12} />{t("Invitation sent to %{who}", { who: names(told) })}</small> : null}
      {no.length ? <small><Icon name="xmark" size={12} />{t(no.length > 1 ? "%{who} can't come today" : "%{who} can't make it today", { who: names(no) })}</small> : null}
    </>
  );
}
