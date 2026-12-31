import OpenWord from "./OpenWord";
import { howFar, t } from "./i18n";
/** The app's list rows: drinks, places, people. Pass `href` or `onClick` to make one tappable. */
import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { LOCATION_HOME_ID, LOCATION_WORK_ID, NOT_PLACES } from "@/constants/Data";
import { placeName } from "./placePage";
import { useCheers, useFriendRelationship } from "@/api/friends";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link } from "../router";
import { ago } from "./ago";
import Avatar from "./Avatar";
import Icon from "./Icon";
import { Cheers } from "./StepArt";
import Button from "./Button";
import Sheet from "./Sheet";
import PressButton from "./PressButton";
import { friendlyError } from "./errors";
import { toast } from "./toast";
import MiniCup from "./MiniCup";
import { inShort } from "./inShort";
import { placeIcon } from "./placeIcon";
import PlaceMark, { DrinkMark } from "./PlaceMark";

/** `press`: the row sinks and springs back before acting (the pickers). */
type Act = { href?: string; onClick?: () => void; end?: ReactNode; selected?: boolean; press?: boolean | "main" };

/** `meta`: a short value on the right of the row (a strength, a distance), as a pill. */
export function Row({ media, title, sub, extra, meta, href, onClick, end, selected, press }: Act & { media: ReactNode; title: ReactNode; sub?: ReactNode; extra?: ReactNode; meta?: ReactNode }) {
  const body = (
    <>
      {media}
      <span className="item-body">
        <span className="item-title">{title}</span>
        {sub ? <span className="item-sub">{sub}</span> : null}
        {extra ? <span className="item-sub">{extra}</span> : null}
      </span>
      {meta ? <span className="item-meta">{meta}</span> : null}
    </>
  );
  // All one button, so its `end` is only a mark (a cross), never a button of its own.
  if (onClick && press === true) return <PressButton className="item" onClick={onClick} aria-pressed={selected}>{body}{end}</PressButton>;
  // A row with its own button (follow…) can't be one big link: keep them side by side.
  if (end && (href || onClick)) {
    return (
      <div className="item item--split">
        {href ? <Link href={href} className="item-main">{body}</Link> : press && onClick ? <PressButton className="item-main" onClick={onClick}>{body}</PressButton> : <button type="button" className="item-main" onClick={onClick} aria-pressed={selected}>{body}</button>}
        <span className="item-end">{end}</span>
      </div>
    );
  }
  if (href) return <Link href={href} className="item">{body}</Link>;
  if (onClick) return <button type="button" className="item" onClick={onClick} aria-pressed={selected}>{body}{end}</button>;
  return <div className="item">{body}{end ? <span className="item-end">{end}</span> : null}</div>;
}

const round = (icon: ReactNode) => <span className="item-media item-media--round">{icon}</span>;
/** A rounded tile for a kind of thing (a drink, a type of place), quieter than the round black disc. */
const tile = (icon: ReactNode) => <span className="item-media item-media--tile">{icon}</span>;

/** `note`: said instead of its address. */
export function LocationRow({ location, note, ...act }: Act & { location: any; note?: string }) {
  if (!location) return null;
  const special = NOT_PLACES.includes(Number(location.id));
  const icon = location.id === LOCATION_HOME_ID ? "house" : location.id === LOCATION_WORK_ID ? "briefcase" : "shrug";
  if (special) return <Row {...act} media={round(<Icon name={icon} size={20} />)} title={placeName(location)} />;
  return (
    <Row
      {...act}
      media={tile(<Icon name={placeIcon(location.type?.name)} size={18} />)}
      title={<span className="marked"><span>{location.name}</span><PlaceMark id={location.id} /></span>}
      sub={<><OpenWord hours={location.hours} />{[location.type?.name, note ?? location.address].filter(Boolean).join(" · ")}</>}
      meta={location.distance ? howFar(location.distance) : undefined}
    />
  );
}

/**
 * Someone's visit to a place: who, what they drank, and how long ago. `logs` are that visit's drinks, newest first; the
 * same drink several times is said once, with how many. Opens the person, or the drink when they can't be shown.
 */
export function ActivityRow({ logs, ...act }: Act & { logs: any[] }) {
  const [last] = logs;
  const u = last.visit?.user;
  const count = new Map<string, number>();
  for (const l of logs) if (l.drink?.name) count.set(l.drink.name, (count.get(l.drink.name) ?? 0) + 1);
  const drinks = [...count].map(([name, n]) => (n > 1 ? `${name} x${n}` : name));
  return (
    <Row
      {...act}
      media={tile(<Avatar userId={u?.user_id} size={36} />)}
      title={u?.username ?? t("Someone")}
      sub={drinks.join(" · ")}
      meta={ago(last.timestamp)}
    />
  );
}

/** `note`: said instead of what sets it apart. `value`: on its right. */
export function DrinkRow({ drink, note, value, ...act }: Act & { drink: any; note?: ReactNode; value?: string }) {
  if (!drink) return null;
  return (
    <Row
      {...act}
      media={tile(<MiniCup drink={drink} />)}
      title={<span className="marked"><span>{drink.name}</span><DrinkMark id={drink.id} /></span>}
      sub={note ?? inShort(drink.name) ?? drink.type?.name}
      meta={value}
    />
  );
}

/** `named`: their name first, then their username: for people you already know. With the Coilà bean on their photo, for whoever has it. */
export function UserRow({ user, follow = true, photo = 48, named, ...act }: Act & { user: any; follow?: boolean; photo?: number; named?: boolean }) {
  if (!user) return null;
  const name = [user.f_name, user.l_name].filter(Boolean).join(" ");
  return (
    <Row
      {...act}
      end={act.end ?? (follow ? <FollowButton userId={user.user_id} size="small" /> : undefined)}
      media={<Avatar userId={user.user_id} size={photo} />}
      title={named && name ? name : user.username}
      sub={named && name ? `@${user.username}` : name}
    />
  );
}

/** Ask, asked, accept, buddies. `code`: from their invite link, so one tap makes you buddies. */
/** Raise a cup to a mate: they're told, and can raise theirs back. Then it's their turn. */
function CheersButton({ userId }: { userId: string }) {
  const { state, busy, send } = useCheers(userId);
  const sent = state === "sent";
  const run = async () => { try { await send(); } catch (e) { toast(friendlyError(e, t("Couldn't send it. Try again.")), "error"); } };
  return (
    <Button variant={sent ? "light" : "primary"} className="cheers" loading={busy} disabled={!state || sent} data-sent={sent || undefined} onClick={run}>
      <Cheers />{sent ? t("Cheers sent") : state === "back" ? t("Cheers back!") : t("Cheers!")}
    </Button>
  );
}

export function FollowButton({ userId: friendId, size = "large", code, ask }: { userId: string; size?: "small" | "large"; code?: string; ask?: boolean }) {
  const { userId } = useAuth();
  const { getString, language } = useStrings();
  const { state, since, isPending, busy, add, remove, refuse, error } = useFriendRelationship(friendId, code, ask);
  const [asking, setAsking] = useState(false);
  if (error || userId === friendId) return null;
  const run = async (what: () => Promise<unknown>) => { try { await what(); } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); } };
  const large = size === "large";
  // Their link is their yes: even if you had only asked before, one tap finishes it.
  const open = state === "none" || state === "asked" || (state === "sent" && !!code);
  const label = state === "buddies" ? getString("user.following") : open && (code || state === "asked") ? t("Accept") : state === "sent" ? t("Asked") : large ? getString("user.follow") : t("Add"); // in a list, the name needs the room
  // In a list it only says so: it ends on their profile, once you've said yes.
  if (!large && state === "buddies") return <span className="friend-mark"><Icon name="check" size={13} /> {label}</span>;
  return (
    <span className="stack-sm" style={{ alignItems: "center" }}>
      <span className="ask">
        <Button data-in={!open || undefined} size={size} variant={open && (large || state === "asked") ? "default" : "light"} loading={isPending || busy} onClick={() => (state === "buddies" ? setAsking(true) : run(open ? () => add() : () => remove()))} aria-haspopup={state === "buddies" ? "dialog" : undefined}>
          {label}
          {large ? <Icon name={state === "buddies" ? "check" : state === "sent" && !open ? "clock" : "user-plus"} size={14} /> : null}
        </Button>
        {large && state === "buddies" ? <CheersButton userId={friendId} /> : null}
        {state === "asked" ? <button type="button" className="icon-btn" disabled={busy} aria-label={t("Refuse")} onClick={() => run(() => refuse())}><Icon name="xmark" /></button> : null}
      </span>
      {large ? (
        <span className="tiny muted ask-note">
          {state === "buddies" && since ? <>{getString("user.following_since")} {format(new Date(since), "PPP", { locale: language === "fr" ? fr : undefined })}</>
            : state === "sent" && !open ? t("Waiting for their yes.")
            : isPending ? null : t("Your friends can see where you are and what you're drinking. You can see theirs too.")}
        </span>
      ) : null}
      <Sheet open={asking} onClose={() => setAsking(false)} title={t("Stop being friends?")}>
        <p>{t("You won't see each other's visits any more, and they aren't told. To be friends again, one of you asks and the other accepts.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setAsking(false)}>{t("Stay friends")}</Button>
          <Button variant="danger" loading={busy} onClick={async () => { await run(() => remove()); setAsking(false); }}>{t("Remove")}</Button>
        </div>
      </Sheet>
    </span>
  );
}
