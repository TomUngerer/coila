import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSelectedUsersQuery } from "@/api/selected";
import { router } from "../router";
import BigButton from "./BigButton";
import PeopleRow from "./PeopleRow";
import { useDraft } from "./draft";
import { t } from "./i18n";
import { friendlyError } from "./errors";

const idsOf = (xs: any[] | undefined) => (xs ?? []).map((u: any) => (typeof u === "string" ? u : u?.user_id ?? u?.id)).filter(Boolean) as string[];

/** Name a group of friends to add them to a check-in in one go. */
export default function GroupForm({ draftKey, initial, submitLabel, busy, onSubmit }: { draftKey: string; initial?: { title: string; friend_ids: string[] }; submitLabel: string; busy: boolean; onSubmit: (d: { title: string; friend_ids: string[] }) => Promise<void> }) {
  const queryClient = useQueryClient();
  const [draft, set, clear] = useDraft(draftKey, () => ({ title: initial?.title ?? "", loaded: !!initial }));
  const { data: users } = useSelectedUsersQuery();
  const [error, setError] = useState("");
  useEffect(() => {
    if (initial && !draft.loaded) {
      set({ title: initial.title, loaded: true });
      queryClient.setQueryData(["selected", "users"], initial.friend_ids);
    }
  }, [initial]);
  const ids = idsOf(users as any[]);
  const submit = async () => {
    if (!draft.title.trim()) return setError(t("Give the group a name."));
    if (!ids.length) return setError(t("Add at least one person."));
    setError("");
    try {
      await onSubmit({ title: draft.title.trim(), friend_ids: ids });
      clear(); // only once it's saved: a failed one keeps what was typed
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't save. Try again.")));
    }
  };
  return (
    <form className="page visit-form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <div className="vf-row vf-name">
        <label htmlFor="group-name">{t("Name")}</label>
        <input id="group-name" value={draft.title} onChange={(e) => { set({ title: e.target.value }); setError(""); }} placeholder={t("Thursday crew")} autoComplete="off" enterKeyHint="done" aria-required="true" />
      </div>
      <PeopleRow big userIds={ids} changeLabel={t("Change who's in the group")} />
      <div className="flow-foot step-foot vf-foot">
        {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
        <BigButton loading={busy} onClick={submit}>{submitLabel}</BigButton>
        <button type="button" className="step-cancel" onClick={() => { clear(); router.back(); }}>{t("cancel")}</button>
      </div>
    </form>
  );
}
