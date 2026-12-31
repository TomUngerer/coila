import { useMe } from "@/api/me";
import { useAuth } from "@/providers/AuthProvider";
import { Link } from "../../../router";
import CapPile from "../../../ui/CapPile";
import Icon from "../../../ui/Icon";
import RecentDays from "../../../ui/RecentDays";
import { Loading } from "../../../ui/State";
import { Favourites, MeHeader, PeriodStats } from "../../../ui/profile";
import { Dancers } from "../../../ui/StepArt";
import { t } from "../../../ui/i18n";

/** Me: your profile, your coffees by period, and what you like. */
export default function Me() {
  const { userId } = useAuth();
  const { data: me, isPending } = useMe();
  if (isPending || !me || !userId) return <Loading />;
  return (
    <div className="page page--wide page--me slab">
      <div className="split split--profile">
        <aside className="stack">
          <MeHeader user={{ ...me, user_id: userId }} />
          <div className="btn-row">
            <Link href="/me/relationships" className="btn btn--light btn--small"><Dancers n={2} /> {t("Friends")}</Link>
            <Link href="/invite" className="btn btn--light btn--grey btn--small"><Icon name="user-plus" size={14} /> {t("Invite friends")}</Link>
            <Link href="/groups" className="btn btn--light btn--small"><Icon name="users" size={14} /> {t("Groups")}</Link>
          </div>
        </aside>
        <div className="stack">
          <PeriodStats userId={userId} />
          <CapPile userId={userId} own />
          <Favourites userId={userId} />
          <RecentDays userId={userId} />
        </div>
      </div>
    </div>
  );
}
