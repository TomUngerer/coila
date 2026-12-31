import { useState } from "react";
import { useBuddies } from "@/api/friends";
import { Link } from "../router";
import { useFriendsOut } from "@/api/visits";
import { plansShown, useOutings } from "@/api/outings";
import { hasPage, placeName } from "./placePage";
import { usePlaceLine } from "./placeLine";
import { useSayYes } from "./SayYes";
import { useAuth } from "@/providers/AuthProvider";
import Avatar from "./Avatar";
import PressButton from "./PressButton";
import { t } from "./i18n";
import { reducedMotion } from "./motionPrefs";
import PlaceLink from "./PlaceLink";
import PlaceMark from "./PlaceMark";

/** "35 min", "2 h": how long they've been there. */
function since(at: any) {
  const min = Math.max(1, Math.round((Date.now() - new Date(at).getTime()) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`;
}

/** Your buddies who are out right now, where, and how far that is: one tap to their bar. `except`: whoever is with you already. `at`: the bar you're in. */
export default function FriendsOut({ except = [], at, max = 3 }: { except?: string[]; at?: any; max?: number }) {
  const { data: outings } = useOutings();
  const goingTo = outings?.plans.find((p) => p.going)?.host_id;
  const { userId } = useAuth();
  const { data: out = [] } = useFriendsOut(userId);
  // Whoever has a card above (Outings.tsx) isn't listed twice.
  const cards = plansShown(outings?.plans, at).map((p) => p.host_id);
  // Nor whoever has got to where you asked them; on the way to you, they aren't to be joined.
  const guests = outings?.asked ?? [], arrived = guests.filter((x) => x.there && x.place !== Number(at)).map((x) => x.id);
  const data = out.filter((f) => !except.includes(String(f.user_id)) && !cards.includes(f.user_id) && !arrived.includes(f.user_id));
  const [all, setAll] = useState(false);
  // Every place with its street, and how far it is when the phone already says where it is.
  const where = usePlaceLine(at);
  if (!data.length) return null;
  // A few at most, so what's below stays in sight.
  const shown = all || data.length <= max + 1 ? data : data.slice(0, max);
  return (
    <section className="recent out-now" aria-labelledby="out-now-title">
      <h2 id="out-now-title"><span className="out-now-dot" aria-hidden="true" /> {t("Friends out today")}</h2>
      <ul>
        {shown.map((f) => (
          <li key={f.user_id}>
            <div className="visit-row">
              <PlaceLink id={f.location.id} className="out-now-go">
                <span className="visit-row-time"><Avatar userId={f.user_id} size={36} /></span>
                <span className="visit-row-body">
                  <span className="visit-row-name marked"><span>{placeName(f.location)}</span><PlaceMark id={f.location.id} /></span>
                  <span className="visit-row-sub">{f.name ?? `@${f.username}`} · {since(f.since)}</span>
                  {where(f.location.id) ? <span className="visit-row-sub">{where(f.location.id)}</span> : null}
                </span>
              </PlaceLink>
              {Number(f.location.id) === Number(at) || !hasPage(f.location.id) ? null : guests.some((x) => x.id === f.user_id && x.going) ? <span className="out-now-join" data-on>{t("joining you")}</span> : <Join id={f.user_id} on={goingTo === f.user_id} />}
            </div>
          </li>
        ))}
        {shown.length < data.length ? <li><button type="button" className="visit-row out-now-more" onClick={() => setAll(true)}>{t("Show all %{n}", { n: data.length })}</button></li> : null}
      </ul>
    </section>
  );
}

/** For someone with no friends here yet: what Today would show, and how to get there. */
export function NoFriendsYet() {
  const { userId } = useAuth();
  const { buddies, sent, isPending, error } = useBuddies(userId);
  if (isPending || error || buddies.length) return null;
  // Asked someone already, from their invite picture say: that's what they're waiting for.
  const asked = sent[0]?.user as { f_name?: string; username?: string } | undefined;
  if (asked) return <p className="step-note no-friends">{t("%{who} hasn't answered yet. Once you're friends, you'll see where they're out here.", { who: asked.f_name || `@${asked.username}` })}</p>;
  return <p className="step-note no-friends">{t("When your friends are out,\nyou'll see where here.")} <Link href="/invite">{t("Invite them!")}</Link></p>;
}

/** "I'm coming": they're told, and Today shows the way there, in a card at the top. */
function Join({ id, on }: { id: string; on: boolean }) {
  const { say, busy, sheet } = useSayYes(() => scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" }));
  return on ? <span className="out-now-join" data-on>{t("on the way")}</span> : <><PressButton className="out-now-join" disabled={busy} onClick={() => say(id)}>{t("Join")}</PressButton>{sheet}</>;
}
