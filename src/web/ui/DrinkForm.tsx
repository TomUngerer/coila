/** Add or correct a coffee in the catalogue. */
import { useEditorsOnly } from "./editing";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSelectedDrinkTypeQuery } from "@/api/selected";
import { router, Screen } from "../router";
import FormFoot from "./FormFoot";
import LabelChips from "./LabelChips";
import { useDrinkAttributes } from "@/api/attributes/attributes";
import { PickerField, TextField } from "./Field";
import { useDraft } from "./draft";
import { t } from "./i18n";
import { friendlyError } from "./errors";

export type DrinkInput = { name: string; type: number; attributes: number[] };

export default function DrinkForm({ draftKey, drink, title, submitLabel, busy, onSubmit }: { draftKey: string; drink?: any; title: string; submitLabel: string; busy: boolean; onSubmit: (d: DrinkInput) => Promise<void> }) {
  useEditorsOnly();
  const queryClient = useQueryClient();
  const [d, set, clear] = useDraft(draftKey, () => ({ name: "", labels: [] as number[], loaded: false }));
  const { data: type } = useSelectedDrinkTypeQuery();
  const [error, setError] = useState("");
  const isNew = draftKey === "drink-new";
  useEffect(() => {
    // Once per form, not per page: coming back from a picker keeps what was typed and picked. A new
    // coffee starts empty, whatever another form picked before it.
    if (d.loaded || (!drink && !isNew)) return;
    set({ name: drink?.name ?? "", labels: drink?.attributes ?? [], loaded: true });
    queryClient.setQueryData(["selected", "drink_type"], drink?.type ?? null);
  }, [drink]);
  const dt: any = type; // not `t`: that's the translator
  const { data: labels = [] } = useDrinkAttributes();
  const reset = () => { clear(); queryClient.setQueryData(["selected", "drink_type"], null); };
  const submit = async () => {
    if (!d.name.trim()) return setError(t("Enter the coffee's name."));
    if (!dt) return setError(t("Choose a type."));
    setError("");
    try {
      await onSubmit({ name: d.name.trim(), type: dt.id, attributes: d.labels });
      reset();
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't save the coffee.")));
    }
  };
  return (
    <form className="page form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <Screen options={{ title, headerTitleAlign: "center" }} />
      <TextField label={t("Name")} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("Coffee name")} autoComplete="off" autoCapitalize="words" required />
      <PickerField label={t("Type")} value={dt?.name} placeholder={t("Select type")} onClick={() => router.push("/search/drink-types")} />
      {labels.length ? (
        <fieldset className="field">
          <legend className="field-label">{t("Good to know")}</legend>
          <LabelChips items={labels} value={d.labels} onChange={(x) => set({ labels: x })} />
        </fieldset>
      ) : null}
      <FormFoot error={error} label={submitLabel} busy={busy} onCancel={() => { reset(); router.back(); }} />
    </form>
  );
}
