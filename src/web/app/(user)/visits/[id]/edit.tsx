import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSelectedDateQuery } from "@/api/selected";
import { useDeleteUserVisit, useUpdateUserVisit, useUserVisit } from "@/api/visits";
import { useSaveVisitDrinks } from "@/api/visit_drinks";
import useStrings from "@/constants/strings";
import { useAuth } from "@/providers/AuthProvider";
import { router, Screen, useLocalSearchParams } from "../../../../router";
import Button from "../../../../ui/Button";
import Icon from "../../../../ui/Icon";
import Sheet from "../../../../ui/Sheet";
import { Empty, Loading } from "../../../../ui/State";
import VisitForm from "../../../../ui/VisitForm";
import { pickVisit, resetSelection, useEditing, useVisitDraft } from "../../../../ui/visitDraft";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";

/** Change or delete a past visit. */
export default function EditVisit() {
  const { getString } = useStrings();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data: visit, isLoading, isError } = useUserVisit(id ?? "");
  const { data: picked } = useSelectedDateQuery();
  const initial = useMemo(() => (picked ? new Date(picked as any) : new Date()), [picked]);
  const draft = useVisitDraft(initial);
  useEffect(() => { if (visit) draft.setIsPrivate(!!visit.is_private); }, [visit?.id]);
  const update = useUpdateUserVisit();
  const saveDrinks = useSaveVisitDrinks();
  const remove = useDeleteUserVisit();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const { userId } = useAuth();
  // Saved or cancelled: the picks are gone, and it isn't to be filled again on the way out.
  const [leaving, setLeaving] = useState(false);

  // Opened in a new tab, or come back to: what the Calendar picks on the way here is missing, so it's taken from the visit itself.
  const mine = !!visit?.id && visit.user_id === userId, ready = useEditing() === id;
  useEffect(() => { if (mine && !ready && !leaving) pickVisit(queryClient, visit); }, [mine, ready, leaving]);

  if (isLoading || (mine && !ready && !leaving)) return <Loading />;
  if (isError || !mine || !id) return <div className="page"><Empty title={getString("edit_visit.empty")} /></div>;

  const done = async (msg: string) => {
    await queryClient.invalidateQueries({ queryKey: ["user_visits"] });
    setLeaving(true);
    resetSelection(queryClient);
    toast(msg);
    router.back();
  };
  const submit = async () => {
    if (!draft.location) return setError(getString("edit_visit.location_error"));
    setError("");
    try {
      await update.mutateAsync({ id, timestamp: draft.date, location_id: draft.location.id, where: draft.location.label ?? "", attendee_ids: draft.attendeeIds, is_private_session: draft.isPrivate });
      // One transaction: if it fails, the visit keeps its drinks and the form keeps your edits.
      await saveDrinks.mutateAsync({
        visitId: id,
        drinks: draft.drinks
          .filter((d) => d.date && !isNaN(new Date(d.date).getTime()))
          .map((d) => ({ id: d.id, timestamp: new Date(d.date).toISOString(), drink_id: Number(d.drink?.id), to_go: !!d.to_go })),
      });
      await done(getString("edit_visit.updated"));
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't save the visit. Try again.")));
    }
  };
  const destroy = async () => {
    try {
      await remove.mutateAsync(id);
      setConfirm(false);
      await done(t("Visit deleted"));
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't delete the visit.")));
    }
  };
  return (
    <>
      {/* Up with the title: it deletes the whole visit, not the place or a drink. */}
      <Screen options={{ headerRight: () => <button type="button" className="icon-btn" onClick={() => setConfirm(true)} aria-label={getString("edit_visit.delete.title")}><Icon name="trash" /></button> }} />
      <VisitForm
        draft={draft}
        submitLabel={getString("edit_visit.button")}
        busy={update.isPending || saveDrinks.isPending}
        error={error}
        onSubmit={submit}
        onCancel={() => { setLeaving(true); resetSelection(queryClient); router.back(); }}
      />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={getString("edit_visit.delete.title")}>
        <p>{getString("edit_visit.delete.subtitle")} {t("Its coffees will be deleted too.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setConfirm(false)}>{getString("edit_visit.delete.cancel")}</Button>
          <Button variant="danger" loading={remove.isPending} onClick={destroy}>{getString("edit_visit.delete.delete")}</Button>
        </div>
      </Sheet>
    </>
  );
}
