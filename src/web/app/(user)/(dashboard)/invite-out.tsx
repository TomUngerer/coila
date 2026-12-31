import { useState } from "react";
import { useBuddies } from "@/api/friends";
import { useMe } from "@/api/me";
import { useLocation } from "@/api/locations";
import { useInviteOut } from "@/api/outings";
import { useUserVisitCurrent } from "@/api/visits";
import { NOT_PLACES } from "@/constants/Data";
import { useAuth } from "@/providers/AuthProvider";
import { ButtonLink } from "../../../ui/Button";
import BigButton from "../../../ui/BigButton";
import { Link, router, useLocalSearchParams } from "../../../router";
import Icon from "../../../ui/Icon";
import Step from "../../../ui/Step";
import { LocationPicker } from "../../../ui/pickers";
import { UserRow } from "../../../ui/rows";
import { SkPeople } from "../../../ui/Skeleton";
import { Empty, Loading, Section } from "../../../ui/State";
import { friendlyError } from "../../../ui/errors";
import { t } from "../../../ui/i18n";
import { toast } from "../../../ui/toast";

/** Ask mates out: the café (the one you're at, or ?place=), then who. Opened from Today or a café's page, and goes back there. */
export default function InviteOut() {
  const { userId } = useAuth();
  const { place } = useLocalSearchParams<{ place?: string }>();
  const { data: me } = useMe();
  const { data: visit, isPending } = useUserVisitCurrent(userId);
  const at = visit?.location && !NOT_PLACES.includes(Number(visit.location.id)) ? Number(visit.location.id) : null;
  if (isPending) return <Loading />;
  const id = place === "choose" ? null : place ? Number(place) : at;
  const choose = (to: string) => router.replace({ pathname: "/invite-out", params: { place: to } });
  if (!id) return (
    <Step title={t("Where to?")} steps={null} back={() => router.back()} list>
      <LocationPicker inStep home={false} onPick={(l) => choose(String(l.id))} />
    </Step>
  );
  return <Who key={id} id={id} hidden={(!!visit?.is_private || !!me?.ninja) && id === at} onChange={() => choose("choose")} />;
}

function Who({ id, hidden, onChange }: { id: number; hidden: boolean; onChange: () => void }) {
  const { userId } = useAuth();
  const { data: place } = useLocation(id);
  const { buddies, isPending } = useBuddies(userId);
  const [picked, setPicked] = useState<string[]>([]);
  const invite = useInviteOut();
  const people = buddies.map((r) => r.user).filter((u) => u?.username);
  const toggle = (u: string) => setPicked((all) => (all.includes(u) ? all.filter((x) => x !== u) : [...all, u]));
  const send = async () => {
    try {
      const n = await invite.mutateAsync({ place: id, userIds: picked });
      toast(n === 1 ? t("1 friend invited") : t("%{n} friends invited", { n }), "success");
      router.back();
    } catch (e) {
      toast(friendlyError(e, t("Couldn't send. Try again.")), "error");
    }
  };
  const rows = (title: string, list: any[], on: boolean) => list.length ? (
    <Section title={title}>
      <ul className={`list list--cards${on ? " list--picked" : ""}`}>
        {list.map((u) => <li key={u.user_id}><UserRow user={u} follow={false} press onClick={() => toggle(u.user_id)} end={on ? <span className="icon-btn" role="img" aria-label={t("Remove %{name}", { name: u.username })}><Icon name="xmark" /></span> : undefined} /></li>)}
      </ul>
    </Section>
  ) : null;
  return (
    <Step title={t("Who's coming?")} steps={null} back={() => router.back()} list
      foot={people.length ? <BigButton disabled={!picked.length} loading={invite.isPending} onClick={send}>{picked.length ? t("Invite (%{n})", { n: picked.length }) : t("Invite")}</BigButton> : null}>
      <BigButton tone="tint" className="invite-place" sub={t("change")} onClick={onChange}>{place?.name ?? "…"}</BigButton>
      {hidden ? <p className="step-note">{t("Your visit is private, but the people you invite will still see this place.")}</p> : null}
      {isPending ? <div className="skel" aria-hidden="true"><SkPeople /></div> : people.length ? (
        <>
          {rows(t("Invited"), people.filter((u) => picked.includes(u.user_id)), true)}
          {rows(t("Your friends"), people.filter((u) => !picked.includes(u.user_id)), false)}
        </>
      ) : <Empty title={t("No one to invite yet")} action={<ButtonLink href="/invite" size="small">{t("Invite friends")}</ButtonLink>}>{t("You can invite your friends.")} <Link href="/explore?tab=people">{t("Find people")}</Link></Empty>}
    </Step>
  );
}
