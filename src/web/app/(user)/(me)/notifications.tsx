import { useEffect, type ReactNode } from "react";
import { formatDistance } from "date-fns";
import { fr } from "date-fns/locale";
import { useDeleteNotification, useMarkNotificationsRead, useNotifications, useReadNotification, useUnreadNotification, useSeeNotifications, type Notification } from "@/api/notifications";
import useStrings from "@/constants/strings";
import { Link, router } from "../../../router";
import { useCheers, useFriendRelationship } from "@/api/friends";
import { useLeaveOuting, useOutings } from "@/api/outings";
import { opensAt } from "../../../../../convex/lib/opens";
import { EDITOR_CHANGES, GOLD_INVITES } from "../../../../../convex/lib/caps";
import Button from "../../../ui/Button";
import Cap from "../../../ui/Cap";
import CoilaCap from "../../../ui/CoilaCap";
import Icon from "../../../ui/Icon";
import { Cheers, Dancers } from "../../../ui/StepArt";
import { AlertsOffer } from "../../../ui/PhoneAlerts";
import PressButton from "../../../ui/PressButton";
import { Empty, Section, SkeletonList } from "../../../ui/State";
import { useSayYes } from "../../../ui/SayYes";
import SwipeRow from "../../../ui/SwipeRow";
import { toast } from "../../../ui/toast";
import { friendlyError } from "../../../ui/errors";
import { at, t } from "../../../ui/i18n";
import { hasPage, notAPlace } from "../../../ui/placePage";

/** What happened: what you haven't opened yet, then the rest. Swipe one to the left to delete it, to the right to move it to the other list. */
export default function Notifications() {
  const { language } = useStrings();
  const { data = [], isPending } = useNotifications();
  const see = useSeeNotifications();
  const markAll = useMarkNotificationsRead();
  const read = useReadNotification();
  const putBack = useUnreadNotification();
  const del = useDeleteNotification();
  const remove = async (id: string) => {
    try { await del.mutateAsync(id); return true; }
    catch (e) { toast(friendlyError(e as Error, t("Couldn't remove it.")), "error"); return false; }
  };
  const fresh = data.some((n) => !n.read && !n.seen);
  useEffect(() => { if (fresh && !see.isPending) see.mutate(); }, [fresh]);

  if (isPending) return <div className="page"><SkeletonList /></div>;
  if (!data.length) return <div className="page"><AlertsOffer /><Empty icon={<Icon name="bell" regular size={28} />} title={t("No notifications yet.")}>{t("When someone adds you as a friend, checks in with you or logs a coffee nearby, you'll see it here.")}</Empty></div>;
  const list = (some: Notification[]) => (
      <ul className="notes" data-read={some[0].read || undefined}>
        {some.map((n) => (
          <SwipeRow key={n.id} edit={n.read ? { label: t("Not read"), name: t("Mark as unread"), icon: "envelope", run: () => putBack.mutate(n.id, { onError: (e) => toast(friendlyError(e, t("Couldn't save. Try again.")), "error") }) }
            : { label: t("Mark read"), name: t("Mark as read"), icon: "envelope-open", run: () => read.mutate(n.id) }}
            remove={{ label: t("Delete"), name: t("Delete this notification"), icon: "trash", run: () => remove(n.id) }}>
            <Row n={n} onOpen={() => { if (!n.read) read.mutate(n.id); }}>
              <span className="visit-row-time" aria-hidden="true">{n.kind === "editor" || n.kind === "editor_ask" ? <CoilaCap size={38} /> : n.cap || n.kind === "gold" ? <Cap colour={n.cap ?? "gold"} size={38} /> : n.kind === "nearby" ? <Icon name="location-dot" size={18} /> : n.kind === "with" || asks(n) ? <Dancers n={2} /> : n.kind === "off" || n.kind === "dropped" ? <Icon name="xmark" size={18} /> : n.kind === "join" || n.kind === "there" ? <Icon name="person-walking" size={18} /> : n.kind === "review" || n.kind === "live_edit" || n.kind === "live_add" ? <Icon name="pen" size={18} /> : n.kind === "edit_ok" ? <Icon name="check" size={18} /> : n.kind === "edit_no" ? <Icon name="xmark" size={18} /> : <Cheers />}</span>
              <span className="visit-row-body">
                <span className="note-text"><Body n={n} /></span>
                <span className="muted">{formatDistance(new Date(n.created_at), new Date(), { addSuffix: true, locale: language === "fr" ? fr : undefined })}</span>
              </span>
            </Row>
            {(n.kind === "cheers" || n.kind === "cheers_back") && n.actor_id && data.find((x) => x.actor_id === n.actor_id && x.kind?.startsWith("cheers"))?.id === n.id
              ? <CheersBack to={n.actor_id} onDone={() => { if (!n.read) read.mutate(n.id); }} /> : null}
            {n.kind === "follow" && n.actor_id && data.find((x) => x.kind === "follow" && x.actor_id === n.actor_id)?.id === n.id
              ? <AcceptThem from={n.actor_id} onDone={() => { if (!n.read) read.mutate(n.id); }} /> : null}
            {asks(n) && data.find((x) => asks(x) && x.actor === n.actor)?.id === n.id
              ? <JoinThem host={n.actor} onDone={() => { if (!n.read) read.mutate(n.id); }} /> : null}
          </SwipeRow>
        ))}
      </ul>
  );
  const unread = data.filter((n) => !n.read), done = data.filter((n) => n.read);
  return (
    <div className="page slab">
      <AlertsOffer />
      {unread.length ? <Section title={t("Unread")} link={<button type="button" className="section-link" disabled={markAll.isPending} onClick={() => markAll.mutate()}>{t("Mark all as read")}</button>}>{list(unread)}</Section> : null}
      {done.length ? <Section title={t("Read")}>{list(done)}</Section> : null}
    </div>
  );
}

/** Under their latest cheers, while it's waiting for yours. */
function CheersBack({ to, onDone }: { to: string; onDone: () => void }) {
  const { state, busy, send } = useCheers(to);
  if (state !== "back") return null;
  const run = async () => {
    try { await send(); toast(t("Cheers sent")); onDone(); } catch (e) { toast(friendlyError(e, t("Couldn't send it. Try again.")), "error"); }
  };
  return <Button size="small" variant="primary" className="note-act cheers" loading={busy} onClick={run}><Cheers />{t("Cheers back!")}</Button>;
}

/** Under a friend request, while it's waiting for your yes. */
function AcceptThem({ from, onDone }: { from: string; onDone: () => void }) {
  const { state, busy, add } = useFriendRelationship(from);
  if (state !== "asked") return null;
  const run = async () => {
    try { await add(); toast(t("You're friends now")); onDone(); } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); }
  };
  return <Button size="small" variant="light" className="note-act note-join" loading={busy} onClick={run}>{t("Accept")}</Button>;
}

/** Under an invitation, until you've answered; after a no, a way back while it's on. Today then shows the way there. */
function JoinThem({ host, onDone }: { host: string | null; onDone: () => void }) {
  const { data } = useOutings();
  const { say, busy, sheet } = useSayYes(() => { onDone(); router.push("/"); });
  const leave = useLeaveOuting();
  const plan = data?.plans.find((p) => p.host === host && !p.going), refused = data?.declined?.find((d) => d.host === host);
  const id = plan?.host_id ?? refused?.host_id;
  if (!id) return null;
  const no = async () => {
    try { await leave.mutateAsync({ hostId: id }); onDone(); } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); }
  };
  return (
    <span className="note-act note-acts">
      <Button size="small" variant="light" className="note-join" loading={busy} disabled={leave.isPending} onClick={() => say(id)}>{t(plan ? "I'm coming" : "I'm coming after all")}</Button>
      {plan ? <Button size="small" variant="light" className="note-no" loading={leave.isPending} disabled={busy} onClick={no}>{t("not today")}</Button> : null}
      {sheet}
    </span>
  );
}

/** Wants you somewhere: there, or now at another café. */
const asks = (n: Notification) => n.kind === "invite" || n.kind === "moved";

/** Opens what it's about (convex/lib/opens.ts). With nothing to open, a tap marks it read. */
function Row({ n, onOpen, children }: { n: Notification; onOpen: () => void; children: ReactNode }) {
  const { data: out } = useOutings();
  const on = asks(n) ? !!out?.plans.some((p) => p.host === n.actor) : !!n.actor && !!out?.coming.includes(n.actor);
  const href = opensAt({ kind: n.kind, actor: n.actor, place: n.place_id && hasPage(n.place_id) ? n.place_id : null, drink: n.drink_id }, on);
  if (href) return <Link href={href} className="visit-row" data-unread={!n.read || undefined} onClick={onOpen}>{children}</Link>;
  return n.read ? <div className="visit-row">{children}</div> : <PressButton className="visit-row" data-unread onClick={onOpen}>{children}</PressButton>;
}

function Body({ n }: { n: Notification }) {
  if (n.kind === "edit_ok") return <>{t("Your change is live, thanks:")} <b>{n.place}</b></>;
  if (n.kind === "cap") return <>{t("Your bean is now gold. Thanks for adding:")} <b>{n.place}</b></>;
  if (n.kind === "gold") return <><b>{t("You've got the golden bean!")}</b> {t("%{n} friends joined thanks to you", { n: GOLD_INVITES })}</>;
  if (n.kind === "editor") return <><b>{t("You've got the Coilà bean!")}</b> {t("Your corrections now go live straight away.")}</>;
  if (n.kind === "edit_no") return <>{t("Your change wasn't kept:")} <b>{n.place}</b>{n.reason ? <>. {n.reason}</> : null}</>;
  if (!n.actor || !n.kind) return <>{n.body}</>;
  const who = <b>@{n.actor}</b>;
  const here = at(n.place ?? "");
  if (n.kind === "editor_ask") return <>{who} {t("has %{n} approved changes. Do they get the Coilà bean?", { n: EDITOR_CHANGES })}</>;
  if (n.kind === "follow") return <>{who} {t("wants to add you as a friend.")}</>;
  if (n.kind === "invited") return <>{who} {t("joined Coilà thanks to you, and you're friends!")}</>;
  if (n.kind === "buddies") return <>{who} {t("and you are now friends!")}</>;
  if (n.kind === "cheers") return <>{who} {t("says")} <span className="note-cheers">{t("Cheers!")}</span></>;
  if (n.kind === "cheers_back") return <>{who} {t("answers")} <span className="note-cheers">{t("Cheers!")}</span></>;
  if (n.kind === "join") return <>{who} {t("is on the way to")} <b>{n.place}</b></>;
  if (n.kind === "invite") return <>{who} {t("asked you to join them")} <b>{here}</b></>;
  if (n.kind === "moved") return <>{who} {t("has moved on: meet")} <b>{here}</b></>;
  if (n.kind === "off") return <>{who} {t("called it off")} <b>{here}</b></>;
  if (n.kind === "dropped") return <>{who} {t("isn't coming after all")} <b>{here}</b></>;
  if (n.kind === "there") return <>{who} {t("is")} <b>{here}</b></>;
  if (n.kind === "live_edit" || n.kind === "live_add") return <>{who} {t(n.kind === "live_add" ? "added" : "changed")} <b>{n.place}</b>. {t("It's already live.")}</>;
  if (n.kind === "review") return <>{who} {t("suggested a change to")} <b>{n.place}</b></>;
  if (n.kind === "nearby") return <>{who} {t("is having a %{drink}", { drink: n.drink ?? t("drink") })} <b>{here}</b>, {t("%{m} m from you.", { m: n.metres ?? "" })}</>;
  const special = n.place_id ? notAPlace(n.place_id) : null;
  return <>{who} {special ? t("checked in with you %{where}.", { where: special }) : t("checked in with you %{at}.", { at: here })}</>;
}
