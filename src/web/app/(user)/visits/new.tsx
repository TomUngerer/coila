import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSelectedDateQuery } from "@/api/selected";
import { useInsertUserVisit } from "@/api/visits";
import { sayBean } from "../../../ui/beans";
import { useInsertVisitDrink } from "@/api/visit_drinks";
import { calculateExpireTime } from "@/helpers/calculateExpireTime";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { router } from "../../../router";
import VisitForm from "../../../ui/VisitForm";
import { resetSelection, useVisitDraft } from "../../../ui/visitDraft";
import { toast } from "../../../ui/toast";
import { t } from "../../../ui/i18n";
import { friendlyError } from "../../../ui/errors";

/** Add a visit you forgot to log, on the day picked in the Calendar. */
export default function NewVisit() {
  const { getString } = useStrings();
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const { data: picked } = useSelectedDateQuery();
  const initial = useMemo(() => (picked ? new Date(picked as any) : new Date()), [picked]);
  const draft = useVisitDraft(initial);
  const insertVisit = useInsertUserVisit();
  const insertDrinks = useInsertVisitDrink();
  const [error, setError] = useState("");

  const submit = async () => {
    if (!draft.location) return setError(getString("add_visit.location_error"));
    setError("");
    try {
      const { id, bean } = await insertVisit.mutateAsync({ user_id: userId, timestamp: draft.date, location_id: draft.location.id, where: draft.location.label ?? "", expires: calculateExpireTime(draft.date), is_private_session: draft.isPrivate, attendee_ids: draft.attendeeIds });
      await insertDrinks.mutateAsync(draft.drinks.map((d) => ({ timestamp: new Date(d.date), drink_id: d.drink.id, to_go: !!d.to_go, user_visit_id: id })));
      await queryClient.invalidateQueries({ queryKey: ["user_visits"] });
      resetSelection(queryClient);
      if (bean) sayBean(bean); else toast(t("Visit added"));
      router.back();
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't add the visit. Try again.")));
    }
  };
  return <VisitForm draft={draft} submitLabel={getString("add_visit.button")} busy={insertVisit.isPending || insertDrinks.isPending} error={error} onSubmit={submit} onCancel={() => { resetSelection(queryClient); router.back(); }} />;
}
