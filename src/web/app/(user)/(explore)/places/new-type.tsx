import { useState } from "react";
import { useInsertLocationType } from "@/api/locations/location_type";
import { router, Screen } from "../../../../router";
import FormFoot from "../../../../ui/FormFoot";
import { TextField } from "../../../../ui/Field";
import { t } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";

export default function NewLocationType() {
  const [name, setName] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [error, setError] = useState("");
  const insert = useInsertLocationType();
  const submit = () => {
    if (!name.trim()) return setError(t("Enter the English name."));
    if (!nameFr.trim()) return setError(t("Enter the French name."));
    insert.mutate({ name: name.trim(), name_fr: nameFr.trim() } as any, { onSuccess: () => router.back(), onError: (e: any) => setError(friendlyError(e, t("Couldn't add it."))) });
  };
  return (
    <form className="page form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <Screen options={{ title: t("New place type"), headerTitleAlign: "center" }} />
      <TextField label={t("Name (English)")} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Tea room")} autoComplete="off" required />
      <TextField label={t("Name (French)")} value={nameFr} onChange={(e) => setNameFr(e.target.value)} placeholder="Salon de thé" autoComplete="off" required />
      <FormFoot error={error} label={t("Add place type")} busy={insert.isPending} />
    </form>
  );
}
