import { useEffect, useRef, useState } from "react";
import { useBuddies } from "@/api/friends";
import { useMe } from "@/api/me";
import { useLocation } from "@/api/locations";
import { MAX_INVITED, useCancelAsked, useClearAsked, useInviteOut, useOutings, type Asked } from "@/api/outings";
import { useFriendsOut, useUserVisitCurrent } from "@/api/visits";
import { NOT_PLACES } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import Button, { ButtonLink } from "../../../ui/Button";
import Avatar from "../../../ui/Avatar";
import BigButton from "../../../ui/BigButton";
import { Link, router, useLocalSearchParams } from "../../../router";
import Icon from "../../../ui/Icon";
import OpenStatus from "../../../ui/OpenStatus";
import Sheet from "../../../ui/Sheet";
import Step from "../../../ui/Step";
import SwipeRow from "../../../ui/SwipeRow";
import { SearchInput } from "../../../ui/Field";
import { normalizeString } from "@/helpers/normalizeString";
import { LocationPicker } from "../../../ui/pickers";
import { Row, UserRow } from "../../../ui/rows";
import { names } from "../../../ui/names";
import { SkPeople } from "../../../ui/Skeleton";
import { Empty, Loading, Section } from "../../../ui/State";
import { friendlyError } from "../../../ui/errors";
import { at as atPlace, t } from "../../../ui/i18n";
import { toast } from "../../../ui/toast";

/** Ask mates out: the café (the one you're at, the last one you asked people to, or ?place=), then who. Opened from Today or a café's page, and goes back there. */
export default function InviteOut() {
  const { userId } = useAuth();
  const { place } = useLocalSearchParams<{ place?: string }>();
  const { data: me } = useMe();
  const { data: visit, isPending } = useUserVisitCurrent(userId);
  const at = visit?.location && !NOT_PLACES.includes(Number(visit.location.id)) ? Number(visit.location.id) : null;
  const outings = useOutings(), asked = outings.data?.asked ?? [];
  const friendsOut = useFriendsOut(userId);
  if (isPending || (outings.isPending && outings.fetchStatus === "fetching") || (friendsOut.isPending && friendsOut.fetchStatus === "fetching")) return <Loading />;
  const last = outings.data?.last;
  const id = place === "choose" ? null : place ? Number(place) : at ?? last;
  const choose = (to: string) => router.replace({ pathname: "/invite-out", params: { place: to } });
  if (!id) return (
    <Step title={t("Where to?")} steps={null} back={() => router.back()} list>
      <LocationPicker inStep home={false} onPick={(l) => choose(String(l.id))} />
    </Step>
  );
  const nearby = (friendsOut.data ?? []).filter((f) => Number(f.location.id) === id).map((f) => f.user_id);
  return <Who key={id} id={id} asked={asked} nearby={nearby} here={(visit?.attendees ?? []).map((u: any) => (typeof u === "string" ? u : u.user_id))} hidden={(!!visit?.is_private || !!me?.ninja) && id === at} onChange={() => choose("choose")} onStay={() => choose(String(id))} />;
}

/** With more friends than this, a search box. */
const MANY = 8;
const ORDER = ["with you", "already there", "on the way", "no answer yet", "maybe next time"];
type Person = { user_id: string; username: string; f_name?: string | null; l_name?: string | null };
const first = (u: Person) => u.f_name || `@${u.username}`;

/**
 * `here`: who's on your visit already, so not to be asked. `nearby`: friends who are in this café. `onStay`: keep to this
 * place, even once nobody's been asked to it.
 */
function Who({ id, asked, here, nearby, hidden, onChange, onStay }: { id: number; asked: Asked[]; here: string[]; nearby: string[]; hidden: boolean; onChange: () => void; onStay: () => void }) {
  const { userId } = useAuth();
  const { data: place } = useLocation(id);
  const { buddies, isPending } = useBuddies(userId);
  // Asked to another café: picked already, to tell them it's this one now.
  const [moved] = useState(() => asked.filter((x) => !x.no && x.place && x.place !== id));
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>(moved.map((x) => x.id));
  // Found by name: first in the list from then on, so they're still in sight once the search is cleared.
  const [front, setFront] = useState<string[]>([]);
  const [asking, setAsking] = useState<Person | null>(null);
  const clear = useClearAsked(), cancel = useCancelAsked(), invite = useInviteOut();
  const people: Person[] = buddies.map((r) => r.user).filter((u) => u?.username);
  // A no is for the day, wherever it is.
  const told = (u: string) => asked.find((x) => x.id === u && (x.no || x.place === id));
  const settled = (u: string) => !!told(u) || here.includes(u) || nearby.includes(u);
  const before = (u: string) => moved.find((x) => x.id === u);
  // With you first, then there or on the way; those who can't last.
  const done = people.flatMap((u) => {
    const been = told(u.user_id);
    const tag = here.includes(u.user_id) ? "with you" : been?.no ? "maybe next time" : been?.there || nearby.includes(u.user_id) ? "already there" : been?.going ? "on the way" : been ? "no answer yet" : null;
    return tag ? [{ u, tag, been }] : [];
  }).sort((a, b) => ORDER.indexOf(a.tag) - ORDER.indexOf(b.tag));
  const open = people.filter((u) => !settled(u.user_id));
  const toTell = open.filter((u) => before(u.user_id)), rest = open.filter((u) => !before(u.user_id)).sort((a, b) => Number(front.includes(b.user_id)) - Number(front.includes(a.user_id)));
  const telling = toTell.filter((u) => picked.includes(u.user_id)), fresh = rest.filter((u) => picked.includes(u.user_id)), n = telling.length + fresh.length;
  const behind = toTell.filter((u) => !picked.includes(u.user_id));
  const nameAll = (all: Person[]) => names(all.map((u) => ({ name: first(u) })));
  // Typed: only who matches, among those asked already too. Whoever is picked stays in sight.
  const wanted = normalizeString(query).replace(/^@/, "");
  const found = (u: Person) => [u.username, `${u.f_name ?? ""}${u.l_name ?? ""}`, u.l_name ?? ""].some((x) => normalizeString(x).includes(wanted));
  const shown = (all: Person[]) => all.filter((u) => found(u) || picked.includes(u.user_id));
  // Taken off the list after a no: only a search still says why they can't be asked.
  const doneShown = done.filter((x) => found(x.u) && (wanted || !x.been?.cleared));
  const nobody = !!wanted && !doneShown.length && !open.some(found);

  const toggle = (u: Person) => {
    const on = picked.includes(u.user_id);
    if (!on && n >= MAX_INVITED) return toast(t("You can invite 20 friends at a time."), "error");
    setPicked((all) => (on ? all.filter((x) => x !== u.user_id) : [...all, u.user_id]));
    if (query) { if (!on) setFront((all) => [...all, u.user_id]); setQuery(""); }
  };
  // Gone without telling them it's this café now: said, rather than left to find out.
  const unsaid = useRef("");
  unsaid.current = telling.length ? nameAll(telling) : "";
  useEffect(() => () => { if (unsaid.current && location.pathname !== "/invite-out") toast(t("%{who}: not told about the change", { who: unsaid.current })); }, []);

  const send = async () => {
    try {
      await invite.mutateAsync({ place: id, userIds: [...telling, ...fresh].map((u) => u.user_id) });
      unsaid.current = "";
      toast([telling.length ? t("Message sent to %{who}", { who: nameAll(telling) }) : "", fresh.length ? t("Invitation sent to %{who}", { who: nameAll(fresh) }) : ""].filter(Boolean).join(" · "), "success");
      router.back();
    } catch (e) {
      toast(friendlyError(e, t("Couldn't send. Try again.")), "error");
    }
  };
  // Back among your friends tomorrow.
  const forget = async (u: Person) => {
    onStay();
    const save = async (undo?: boolean) => { try { await clear.mutateAsync({ userId: u.user_id, undo }); return true; } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); return false; } };
    if (!(await save())) return false;
    toast(first(u), "info", { label: t("Off your list"), action: { label: t("Undo"), run: () => void save(true) } });
    return true;
  };
  const callOff = async (u: Person) => {
    onStay();
    try { await cancel.mutateAsync([u.user_id]); toast(t("Message sent to %{who}", { who: first(u) }), "success"); } catch (e) { toast(friendlyError(e, t("Couldn't send. Try again.")), "error"); }
    setAsking(null);
  };
  // They stay where they are when picked, so a second tap lands on who it was meant for.
  const rows = (title: string, list: Person[]) => list.length ? (
    <Section title={title}>
      <ul className="list list--cards">
        {list.map((u) => {
          const on = picked.includes(u.user_id), was = before(u.user_id);
          return <li key={u.user_id} data-picked={on || undefined}><UserRow user={u} named follow={false} press selected={on} onClick={() => toggle(u)} end={on ? <span className="picked-tick"><Icon name="check" size={18} /></span> : was?.where ? <span className="asked-tag">{atPlace(was.where)}</span> : undefined} /></li>;
        })}
      </ul>
    </Section>
  ) : null;
  return (
    <Step title={t("Who's coming?")} steps={null} back={() => router.back()} list
      foot={people.length ? (
        <>
          {behind.length ? <p className="step-note">{t("Still meeting %{who} %{at}", { who: nameAll(behind), at: atPlace(before(behind[0].user_id)?.where ?? "") })}</p> : null}
          <BigButton disabled={!n} loading={invite.isPending} onClick={send} sub={!n ? t("choose a friend") : !telling.length ? undefined : t(fresh.length ? "and tell %{who}" : "tell %{who}", { who: nameAll(telling) })}>
            {telling.length && !fresh.length ? t("We've moved!") : fresh.length ? t("Invite (%{n})", { n: fresh.length }) : t("Invite")}
          </BigButton>
        </>
      ) : null}>
      <div className="invite-where">
        <BigButton className="invite-place" sub={t("change")} onClick={onChange}>{place?.name ?? "…"}</BigButton>
        <OpenStatus locationId={id} closed />
      </div>
      {hidden ? <p className="step-note">{t("Your visit is private, but the people you invite will still see this place.")}</p> : null}
      <p className="sr-only" role="status">{n ? t(n === 1 ? "1 friend picked" : "%{n} friends picked", { n }) : ""}</p>
      {isPending ? <div className="skel" aria-hidden="true"><SkPeople /></div> : people.length ? (
        <>
          {people.length > MANY ? <SearchInput value={query} onChange={setQuery} placeholder={t("Name or username")} label={t("Search people")} /> : null}
          {doneShown.length ? (
            <Section title={t(doneShown.every((x) => x.tag === "with you" || x.tag === "already there") ? "Already here" : "Already invited")}>
              <ul className="list list--cards list--stack list--asked">
                {doneShown.map(({ u, tag, been }) => {
                  const no = !!been?.no && !been.cleared, off = !!been && !been.no && !been.there && !here.includes(u.user_id) && !nearby.includes(u.user_id);
                  const name = t(no ? "Remove %{name}" : "Cancel %{name}'s invitation", { name: first(u) }), act = () => (no ? void forget(u) : setAsking(u));
                  const line = <Row media={<Avatar userId={u.user_id} size={34} />} title={first(u)}
                    end={<><span className="asked-tag" data-going={tag === "with you" || tag === "on the way" || tag === "already there" || undefined}>{t(tag)}</span>{no || off ? <button type="button" className="icon-btn" aria-label={name} disabled={clear.isPending} onClick={act}><Icon name="xmark" size={16} /></button> : null}</>} />;
                  if (!no && !off) return <li key={u.user_id} data-no={been?.no || undefined}>{line}</li>;
                  return <SwipeRow key={u.user_id} remove={{ label: t(no ? "Remove" : "Cancel"), name, icon: "xmark", asks: off, run: () => (no ? forget(u) : setAsking(u)) }}><div data-no={no || undefined}>{line}</div></SwipeRow>;
                })}
              </ul>
            </Section>
          ) : null}
          {rows(t("To tell"), shown(toTell))}
          {rows(t("Your friends"), shown(rest))}
          {nobody ? <p className="step-note">{t("No one by that name.")}</p> : done.some((x) => !x.been?.cleared) || open.length ? null : <p className="step-note">{t("No one else to invite today.")}</p>}
        </>
      ) : <Empty title={t("No one to invite yet")} action={<ButtonLink href="/invite" size="small">{t("Invite friends")}</ButtonLink>}>{t("You can invite your friends.")} <Link href="/explore?tab=people">{t("Find people")}</Link></Empty>}
      <Sheet open={!!asking} onClose={() => setAsking(null)} title={t("Cancel this invitation?")}>
        <p>{t("%{who} will be told.", { who: asking ? first(asking) : "" })}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setAsking(null)}>{t("Keep it")}</Button>
          <Button variant="danger" loading={cancel.isPending} onClick={() => { if (asking) void callOff(asking); }}>{t("Cancel the invitation")}</Button>
        </div>
      </Sheet>
    </Step>
  );
}
