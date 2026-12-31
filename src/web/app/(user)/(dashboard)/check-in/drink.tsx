import { useCanEdit } from "../../../../ui/editing";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useUserVisitCurrent } from "@/api/visits";
import { useUsuals } from "@/api/visits/usuals";
import { useSelectedDrinkQuery } from "@/api/selected";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router } from "../../../../router";
import BigButton from "../../../../ui/BigButton";
import { coming } from "../../../../ui/coming";
import { Segmented } from "../../../../ui/Field";
import Icon from "../../../../ui/Icon";
import Step from "../../../../ui/Step";
import Steps from "../../../../ui/Steps";
import { rollAway } from "../../../../ui/circle";
import { t } from "../../../../ui/i18n";
import { SkeletonList } from "../../../../ui/State";
import { hasPage } from "../../../../ui/placePage";
import { LOCATION_HOME_ID, LOCATION_WORK_ID } from "@/constants/Data";
import { DrinkPicker } from "../../../../ui/pickers";
import { useLogDrink } from "../../../../ui/useLogDrink";

/**
 * Step 3: what you're drinking. Sitting in or to go, your usual for that (or the one you have at home), then every coffee.
 * A tap logs it.
 */
export default function AddDrink() {
  const { userId } = useAuth();
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  // One just added to Coilà from here ("Not in the list?"): it only has to be confirmed.
  const { data: added } = useSelectedDrinkQuery();
  const visit = useUserVisitCurrent(userId), { data: current, isPending: loadingVisit } = visit;
  const usual = useUsuals();
  const [toGo, setToGo] = useState(false);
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

  const at = current?.location?.id == null ? null : Number(current.location.id);
  const atCafe = at !== null && hasPage(at);
  const { home, work, sit, go } = usual.data ?? {};
  /** Your usual here, and for how you're having it. */
  const yours = atCafe ? (toGo ? go : sit) : at === LOCATION_HOME_ID ? home : at === LOCATION_WORK_ID ? work : null;
  const submit = (d: { id: any; name?: string }, to_go = atCafe && toGo) => {
    if (!current?.id || isPending) return;
    log(current, { id: d.id, name: d.name, to_go }, { onLogged: () => { choose(null); rollAway(() => router.replace("/")); } });
  };
  const say = atCafe ? (
    <Segmented<"sit" | "go"> label={t("Sitting in or to go?")} value={toGo ? "go" : "sit"} onChange={(x) => setToGo(x === "go")}
      options={[{ value: "sit", label: <><Icon name="coffee-cup" size={17} /> {t("Sitting in")}</> }, { value: "go", label: <><Icon name="takeaway" size={19} /> {t("To go")}</> }]} />
  ) : null;
  if (added?.id) {
    return (
      <Step title={getString("home.actions.drink.title")} steps={<Steps at={2} />} back={() => choose(null)}
        foot={<BigButton loading={isPending} disabled={!current?.id} onClick={() => submit(added)}>{getString("home.actions.drink.submit")}</BigButton>}>
        <BigButton tone="tint" onClick={() => choose(null)} sub={t("change")}>{added.name}</BigButton>
        {say ? <div className="slab sit-go">{say}</div> : null}
      </Step>
    );
  }
  return (
    <Step title={getString("home.actions.drink.title")} steps={<Steps at={2} />} cancel list>
      {/* All at once: the buttons never push the list down under your thumb. */}
      {coming(visit, usual) ? <SkeletonList /> : (
        <>
          {/* First how, then your usual for that: the two never disagree. */}
          {say ? <div className="slab sit-go">{say}</div> : null}
          {yours ? (
            <div className="usuals"><BigButton tone="tint" disabled={isPending} sub={t("your usual")} onClick={() => submit(yours)}>{yours.name}</BigButton></div>
          ) : atCafe && (sit || go) ? (
            // Its place is kept, so the list doesn't move under your thumb when you switch.
            <p className="step-note usuals usuals--none">{t(toGo ? "No usual to go yet" : "No usual sitting in yet")}</p>
          ) : null}
          {yours || (atCafe && (sit || go)) ? <p className="step-note usuals-else">{t(yours ? "Something else?" : "Pick one:")}</p> : null}
          <DrinkPicker inStep onPick={(d) => submit(d)} />
        </>
      )}
      {canEdit ? <p className="step-note">{getString("home.actions.drink.not_in_the_list")} <Link href="/drinks/new">{getString("home.actions.drink.add_it")}</Link></p> : null}
    </Step>
  );
}
