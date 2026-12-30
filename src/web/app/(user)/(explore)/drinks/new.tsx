import { useQueryClient } from "@tanstack/react-query";
import { useInsertDrink } from "@/api/drinks";
import { router, useLocalSearchParams } from "../../../../router";
import DrinkForm from "../../../../ui/DrinkForm";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";

/** Add a drink that isn't in the list, then go back to the check-in or visit that needed it, with it picked. From Explore, to its page. */
export default function NewDrink() {
  const queryClient = useQueryClient();
  const insert = useInsertDrink();
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <DrinkForm draftKey="drink-new" title={t("New coffee")} submitLabel={t("Add coffee")} busy={insert.isPending} onSubmit={async (data) => {
    const r: any = await insert.mutateAsync(data);
    queryClient.setQueryData(["selected", "drink"], { id: r?.id, name: r?.name ?? data.name });
    toast(t("%{name} added", { name: data.name }));
    if (from === "explore") router.replace(`/drinks/${r?.id}`);
    else router.back();
  }} />;
}
