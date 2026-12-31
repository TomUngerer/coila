import { useUser } from "@/api/users";
import { useFriendRelationship } from "@/api/friends";
import { useCaps, useGolden } from "@/api/caps";
import { useTastes } from "@/api/tastes";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import { useAuth } from "@/providers/AuthProvider";
import { Link, Screen, useLocalSearchParams } from "../../../../../router";
import { useListedUser } from "../../../../../ui/known";
import { coming } from "../../../../../ui/coming";
import { SkBelow } from "../../../../../ui/Skeleton";
import { Empty, Loading } from "../../../../../ui/State";
import { Favourites, ProfileHeader, UserTotals } from "../../../../../ui/profile";
import CapPile from "../../../../../ui/CapPile";
import Icon from "../../../../../ui/Icon";
import RecentDays from "../../../../../ui/RecentDays";
import { t } from "../../../../../ui/i18n";

/** Someone's profile. */
export default function UserPage() {
  const { userId } = useAuth();
  const { username, ponsh, ask } = useLocalSearchParams<{ username: string; ponsh?: string; ask?: string }>();
  const { data, isError } = useUser(username ?? null, ponsh);
  const listed = useListedUser(username);
  const user = data ?? (ponsh ? undefined : listed); // an invite link says more than the list does
  return (
    <>
      <Screen options={{ title: username ? `@${user?.username ?? username}` : "", headerShown: isError }} />
      {isError ? <div className="page"><Empty title={t("No one goes by that name.")} action={<Link href="/explore?tab=people" className="btn btn--small">{t("Find people")}</Link>} /></div>
        : !user ? <Loading /> : (
        <div className="page page--wide page--me page--them slab">
          <div className="split split--profile">
            <aside><ProfileHeader user={user} code={user.invites ? ponsh : undefined} ask={!!ask} /></aside>
            <div className="stack">
              <Nights id={user.user_id} username={user.username} own={user.user_id === userId} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Their nights are for their buddies: the server sends nothing to anyone else (convex/lib/buddies.ts). */
function Nights({ id, username, own }: { id: string; username: string; own: boolean }) {
  const { state, isPending } = useFriendRelationship(id);
  const known = own || state === "buddies";
  // The cards arrive together, rather than each pushing the next one down.
  const waiting = coming(useCaps(id), useGolden(id), useTastes(id, 5), useUserFavouriteLocationsList(id, 5));
  if (waiting || (isPending && !own)) return <SkBelow />;
  return (
    <>
      {known ? <UserTotals userId={id} /> : null}
      <CapPile userId={id} username={username} own={own} />
      <Favourites userId={id} />
      {known ? <RecentDays userId={id} own={own} /> : <p className="buddies-only"><Icon name="lock" size={14} /> {t("Only their friends can see their visits.")}</p>}
    </>
  );
}
