import { useCanEdit } from "../../../../ui/editing";
import { useQueryClient } from "@tanstack/react-query";
import { useUserVisitCurrent } from "@/api/visits";
import { useSelectedDrinkQuery } from "@/api/selected";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router } from "../../../../router";
import BigButton from "../../../../ui/BigButton";
import Step from "../../../../ui/Step";
import Steps from "../../../../ui/Steps";
import { rollAway } from "../../../../ui/circle";
import { t } from "../../../../ui/i18n";
import { DrinkPicker } from "../../../../ui/pickers";
import { useLogDrink } from "../../../../ui/useLogDrink";

/** Step 3: what you're drinking. A tap on a coffee logs it: there's nothing else to say about it. */
export default function AddDrink() {
  const { userId } = useAuth();
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  // One just added to Coilà from here ("Not in the list?"): it only has to be confirmed.
  const { data: added } = useSelectedDrinkQuery();
  const { data: current, isPending: loadingVisit } = useUserVisitCurrent(userId);
  const { log, isPending } = useLogDrink();
  const choose = (d: { id: any; name: string } | null) => queryClient.setQueryData(["selected", "drink"], d);

  if (!loadingVisit && !current?.id) {
    return (
      <Step title={t("No visit in progress")} steps={<Steps at={2} />} cancel>
        <p className="step-note">{t("Check in at a café first, then add your coffee.")}</p>
        <BigButton onClick={() => router.replace("/check-in/place")}>{t("Check in")}</BigButton>
      </Step>
    );
  }

  const submit = (d: { id: any; name?: string }) => {
    if (!current?.id || isPending) return;
    log(current, d, { onLogged: () => { choose(null); rollAway(() => router.replace("/")); } });
  };
  if (added?.id) {
    return (
      <Step title={getString("home.actions.drink.title")} steps={<Steps at={2} />} back={() => choose(null)}
        foot={<BigButton loading={isPending} disabled={!current?.id} onClick={() => submit(added)}>{getString("home.actions.drink.submit")}</BigButton>}>
        <BigButton tone="tint" onClick={() => choose(null)} sub={t("change")}>{added.name}</BigButton>
      </Step>
    );
  }
  return (
    <Step title={getString("home.actions.drink.title")} steps={<Steps at={2} />} cancel list>
      <DrinkPicker inStep location={current?.location} onPick={submit} />
      {canEdit ? <p className="step-note">{getString("home.actions.drink.not_in_the_list")} <Link href="/drinks/new">{getString("home.actions.drink.add_it")}</Link></p> : null}
    </Step>
  );
}
