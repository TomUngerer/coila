import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFriendsOut } from "@/api/visits";
import { useUpdateMe } from "@/api/me";
import { useAuth } from "@/providers/AuthProvider";
import { api, m, q } from "@/lib/convex";
import { router, Screen } from "../../../router";
import Avatar from "../../../ui/Avatar";
import BigButton from "../../../ui/BigButton";
import { at, t } from "../../../ui/i18n";
import { invite, takeInvite } from "../../../ui/invited";
import { placeName } from "../../../ui/placePage";
import { ErrorNotice, Loading } from "../../../ui/State";
import { setWelcomed } from "../../../ui/welcomed";

type Friend = { id: string; name: string; friends: boolean };

/**
 * A new account that came by an invite. The invite page said that signing up makes them friends (or asks, from a
 * picture), so that's done here, and said; then straight to the first coffee. No tour: it's in Settings.
 */
export default function Joined() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const update = useUpdateMe();
  const [friend, setFriend] = useState<Friend | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { data: out = [] } = useFriendsOut(userId);

  const join = async () => {
    setError(null);
    try {
      const from = invite();
      const u = from && await q(api.people.user, { username: from.username, ...(from.code ? { code: from.code } : {}) });
      // Gone, renamed, or opened with no invite: on to Today, which starts with the tour.
      if (!u) { takeInvite(); return router.replace("/"); }
      // They may have asked first (Tom does, everyone new): then it's a yes, even from a picture.
      const done = await m(api.people.follow, { friendId: u.user_id, ...(from.code && u.invites ? { code: from.code } : { ask: true }) });
      takeInvite();
      setWelcomed();
      update.mutate({ updates: { welcome: false } });
      setFriend({ id: u.user_id, name: u.f_name || `@${u.username}`, friends: !!done?.friends });
      for (const k of ["friends", "followers", "friends_out"]) queryClient.invalidateQueries({ queryKey: [k] });
    } catch (e) {
      setError(e);
    }
  };
  useEffect(() => { join(); }, []);

  const header = <Screen options={{ headerLeft: () => null, pageTitle: "Welcome to Coilà" }} />;
  if (error) return <>{header}<div className="page"><ErrorNotice error={error} retry={join} /></div></>;
  if (!friend) return <>{header}<Loading /></>;
  const there = friend.friends ? out.find((f) => f.user_id === friend.id) : null;
  return (
    <>
      {header}
      <div className="page flow step joined">
        <div className="joined-faces" data-friends={friend.friends || undefined} aria-hidden="true"><Avatar userId={friend.id} size={104} /><Avatar userId={userId} size={104} /></div>
        <h1 className="step-title">{friend.friends ? t("You and %{who} are friends", { who: friend.name }) : t("You've asked %{who} to be friends", { who: friend.name })}</h1>
        <div className="step-body">
          <p className="welcome-text">{!friend.friends ? t("We'll tell you when they say yes. Until then, neither of you sees where the other is.")
            : there ? t("%{who} is at %{place} right now.", { who: friend.name, place: placeName(there.location), at: at(placeName(there.location)) })
            : t("Next time %{who} is out for coffee, you'll see where on Today.", { who: friend.name })}</p>
        </div>
        <div className="flow-foot step-foot">
          <BigButton tone="tint" onClick={() => router.replace("/check-in/place")}>{t("Add my first coffee")}</BigButton>
          <button type="button" className="step-cancel" onClick={() => router.replace("/")}>{t("Later")}</button>
        </div>
      </div>
    </>
  );
}
