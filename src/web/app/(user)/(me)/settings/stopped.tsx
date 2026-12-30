import { useSetStopped, useStopped } from "@/api/edits";
import { useIsAdmin } from "@/api/me";
import { router } from "../../../../router";
import Button from "../../../../ui/Button";
import Icon from "../../../../ui/Icon";
import { UserRow } from "../../../../ui/rows";
import { Empty, ErrorNotice, SkeletonList } from "../../../../ui/State";
import { friendlyError } from "../../../../ui/errors";
import { t } from "../../../../ui/i18n";
import { toast } from "../../../../ui/toast";

/** Admins: who can't add or correct places and drinks, and letting them again. */
export default function Stopped() {
  const { data: isAdmin, isPending: asking } = useIsAdmin();
  const { data = [], isPending, error, refetch } = useStopped(!!isAdmin);
  const set = useSetStopped();
  if (!asking && !isAdmin) return <div className="page"><Empty title={t("Only admins can see this.")} /></div>;
  if (error) return <div className="page"><ErrorNotice error={error} retry={refetch} /></div>;
  if (asking || isPending) return <div className="page"><SkeletonList /></div>;
  if (!data.length) return <div className="page"><Empty icon={<Icon name="check" size={28} />} title={t("Everyone can edit")}>{t("People whose edits you stop show up here.")}</Empty></div>;
  const allow = async (u: { user_id: string; username: string }) => {
    try {
      await set.mutateAsync({ user: u.user_id, stopped: false });
      toast(t("@%{name} can edit again", { name: u.username }));
    } catch (e) {
      toast(friendlyError(e, t("Couldn't save. Try again.")), "error");
    }
  };
  return (
    <div className="page slab people">
      <p className="muted">{t("They can't add or correct places and coffees. They haven't been told.")}</p>
      <ul className="list list--stack">
        {data.map((u) => <li key={u.user_id}><UserRow user={u} press="main" onClick={() => router.push(`/@${u.username}`)} end={<Button variant="light" size="small" disabled={set.isPending} onClick={() => allow(u)}>{t("Allow again")}</Button>} /></li>)}
      </ul>
    </div>
  );
}
