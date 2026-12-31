import { useState } from "react";
import { useDeleteFriendGroup, useFriendGroup, useUpdateFriendGroup } from "@/api/groups";
import { router, Screen, useLocalSearchParams } from "../../../../router";
import Button from "../../../../ui/Button";
import GroupForm from "../../../../ui/GroupForm";
import Icon from "../../../../ui/Icon";
import Sheet from "../../../../ui/Sheet";
import { Empty, Loading } from "../../../../ui/State";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";

export default function EditGroup() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: group, isLoading } = useFriendGroup(id);
  const update = useUpdateFriendGroup(id);
  const del = useDeleteFriendGroup();
  const [confirm, setConfirm] = useState(false);
  if (isLoading) return <Loading />;
  if (!group) return <div className="page"><Empty title={t("This group doesn't exist any more.")} /></div>;
  return (
    <>
      <Screen options={{ headerRight: () => <button type="button" className="icon-btn" onClick={() => setConfirm(true)} aria-label={t("Delete group")}><Icon name="trash" /></button> }} />
      <GroupForm
        draftKey={`group-${id}`}
        initial={{ title: group.title ?? "", friend_ids: group.friend_ids ?? [] }}
        submitLabel={t("Save changes")}
        busy={update.isPending}
        onSubmit={async (d) => { await update.mutateAsync(d); toast(t("Group updated")); router.back(); }}
      />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={t("Delete group")}>
        <p>{t("Everyone in the group will still be your friend.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setConfirm(false)}>{t("Cancel")}</Button>
          <Button variant="danger" loading={del.isPending} onClick={() => del.mutate(id!, { onSuccess: () => { toast(t("Group deleted")); router.back(); }, onError: (e: any) => { setConfirm(false); toast(friendlyError(e, t("Couldn't delete the group. Try again.")), "error"); } })}>{t("Delete")}</Button>
        </div>
      </Sheet>
    </>
  );
}
