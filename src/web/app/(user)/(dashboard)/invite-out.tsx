import { useState } from "react";
import { useBuddies } from "@/api/friends";
import { useMe } from "@/api/me";
import { useLocation } from "@/api/locations";
import { useClearAsked, useInviteOut, useOutings, type Asked } from "@/api/outings";
import { useUserVisitCurrent } from "@/api/visits";
import { NOT_PLACES } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import { ButtonLink } from "../../../ui/Button";
import Avatar from "../../../ui/Avatar";
import BigButton from "../../../ui/BigButton";
import { Link, router, useLocalSearchParams } from "../../../router";
import Icon from "../../../ui/Icon";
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
import { t } from "../../../ui/i18n";
import { toast } from "../../../ui/toast";

/** Ask mates out: the café (the one you're at, the last one you asked people to, or ?place=), then who. Opened from Today or a café's page, and goes back there. */
export default function InviteOut() {
  const { userId } = useAuth();
  const { place } = useLocalSearchParams<{ place?: string }>();
  const { data: me } = useMe();
  const { data: visit, isPending } = useUserVisitCurrent(userId);
  const at = visit?.location && !NOT_PLACES.includes(Number(visit.location.id)) ? Number(visit.location.id) : null;
  const outings = useOutings(), asked = outings.data?.asked ?? [];
  if (isPending || (outings.isPending && outings.fetchStatus === "fetching")) return <Loading />;
  const last = [...asked].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0]?.place;
  const id = place === "choose" ? null : place ? Number(place) : at ?? last;
  const choose = (to: string) => router.replace({ pathname: "/invite-out", params: { place: to } });
  if (!id) return (
    <Step title={t("Where to?")} steps={null} back={() => router.back()} list>
      <LocationPicker inStep home={false} onPick={(l) => choose(String(l.id))} />
    </Step>
  );
  return <Who key={id} id={id} asked={asked} here={(visit?.attendees ?? []).map((u: any) => (typeof u === "string" ? u : u.user_id))} hidden={(!!visit?.is_private || !!me?.ninja) && id === at} onChange={() => choose("choose")} onStay={() => choose(String(id))} />;
}

/** With more friends than this, a search box. */
const MANY = 8;
const ORDER = ["with you", "on the way", "told", "maybe next time"];

/** `here`: who's on your visit already, so not to be asked. `onStay`: keep to this place, even once nobody's been asked to it. */
function Who({ id, asked, here, hidden, onChange, onStay }: { id: number; asked: Asked[]; here: string[]; hidden: boolean; onChange: () => void; onStay: () => void }) {
  const { userId } = useAuth();
  const { data: place } = useLocation(id);
  const { buddies, isPending } = useBuddies(userId);
  // Asked to another café: picked already, to tell them it's this one now.
  const [moved] = useState(() => asked.filter((x) => !x.no && x.place && x.place !== id));
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>(moved.map((x) => x.id));
  const clear = useClearAsked(), invite = useInviteOut();
  const people = buddies.map((r) => r.user).filter((u) => u?.username);
  // A no is for the day, wherever it is.
  const told = (u: string) => asked.find((x) => x.id === u && (x.no || x.place === id));
  const chosen = people.filter((u) => picked.includes(u.user_id) && !told(u.user_id) && !here.includes(u.user_id)), telling = moved.filter((x) => chosen.some((u) => u.user_id === x.id));
  // With you first, then on the way; those who can't last.
  const done = people.flatMap((u) => {
    const been = told(u.user_id);
    if (been?.cleared) return [];
    const tag = here.includes(u.user_id) ? "with you" : !been ? null : been.going ? "on the way" : been.no ? "maybe next time" : "told";
    return tag ? [{ u, tag }] : [];
  }).sort((a, b) => ORDER.indexOf(a.tag) - ORDER.indexOf(b.tag));
  const rest = people.filter((u) => !told(u.user_id) && !here.includes(u.user_id) && !picked.includes(u.user_id));
  // Typed: only who matches, among those asked already too. Whoever is picked stays in sight.
  const wanted = normalizeString(query).replace(/^@/, "");
  const found = (u: { username: string; f_name?: string | null; l_name?: string | null }) => [u.username, `${u.f_name ?? ""}${u.l_name ?? ""}`, u.l_name ?? ""].some((x) => normalizeString(x).includes(wanted));
  const doneShown = done.filter((x) => found(x.u)), restShown = rest.filter(found);
  const onlyMoved = !!chosen.length && telling.length === chosen.length;
  const toggle = (u: string) => setPicked((all) => (all.includes(u) ? all.filter((x) => x !== u) : [...all, u]));
  const send = async () => {
    try {
      const n = await invite.mutateAsync({ place: id, userIds: chosen.map((u) => u.user_id) });
      toast(onlyMoved ? t(telling.length > 1 ? "%{who} have been told" : "%{who} has been told", { who: names(telling) }) : n === 1 ? t("1 friend invited") : t("%{n} friends invited", { n }), "success");
      router.back();
    } catch (e) {
      toast(friendlyError(e, t("Couldn't send. Try again.")), "error");
    }
  };
  // Back among your friends tomorrow.
  const forget = async (who: string) => {
    onStay();
    try { await clear.mutateAsync(who); return true; } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); return false; }
  };
  const row = (u: any, on: boolean) => (
    <UserRow user={u} follow={false} press onClick={() => { toggle(u.user_id); setQuery(""); }} end={on ? <span className="icon-btn" role="img" aria-label={t("Remove %{name}", { name: u.username })}><Icon name="xmark" /></span> : undefined} />
  );
  const rows = (title: string, list: any[], on: boolean) => list.length ? (
    <Section title={title}>
      <ul className={`list list--cards${on ? " list--picked" : ""}`}>{list.map((u) => <li key={u.user_id}>{row(u, on)}</li>)}</ul>
    </Section>
  ) : null;
  return (
    <Step title={t("Who's coming?")} steps={null} back={() => router.back()} list
      foot={people.length ? (
        <BigButton disabled={!chosen.length} loading={invite.isPending} onClick={send} sub={onlyMoved ? t("tell %{who}", { who: names(telling) }) : undefined}>
          {onlyMoved ? t("We've moved!") : chosen.length ? t("Invite (%{n})", { n: chosen.length }) : t("Invite")}
        </BigButton>
      ) : null}>
      <BigButton className="invite-place" sub={t("change")} onClick={onChange}>{place?.name ?? "…"}</BigButton>
      {hidden ? <p className="step-note">{t("Your visit is private, but the people you invite will still see this place.")}</p> : null}
      {isPending ? <div className="skel" aria-hidden="true"><SkPeople /></div> : people.length ? (
        <>
          {people.length > MANY ? <SearchInput value={query} onChange={setQuery} placeholder={t("Name or username")} label={t("Search people")} /> : null}
          {doneShown.length ? (
            <Section title={t(done.every((x) => x.tag === "with you") ? "Already here" : "Already invited")}>
              <ul className="list list--cards list--stack list--asked">
                {doneShown.map(({ u, tag }) => {
                  const line = <Row media={<Avatar userId={u.user_id} size={34} />} title={u.username} end={<span className="asked-tag" data-going={tag === "with you" || tag === "on the way" || undefined}>{t(tag)}</span>} />;
                  if (tag !== "maybe next time") return <li key={u.user_id}>{line}</li>;
                  return <SwipeRow key={u.user_id} remove={{ label: t("Remove"), name: t("Remove %{name}", { name: u.username }), icon: "xmark", run: () => forget(u.user_id) }}><div data-no>{line}</div></SwipeRow>;
                })}
              </ul>
            </Section>
          ) : null}
          {rows(t(onlyMoved ? "Invited" : "To invite"), chosen, true)}
          {rows(t("Your friends"), restShown, false)}
          {wanted && !doneShown.length && !restShown.length ? <p className="step-note">{t("No one by that name.")}</p> : done.length || chosen.length || rest.length ? null : <p className="step-note">{t("No one else to invite today.")}</p>}
        </>
      ) : <Empty title={t("No one to invite yet")} action={<ButtonLink href="/invite" size="small">{t("Invite friends")}</ButtonLink>}>{t("You can invite your friends.")} <Link href="/explore?tab=people">{t("Find people")}</Link></Empty>}
    </Step>
  );
}
