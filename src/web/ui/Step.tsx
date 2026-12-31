import { useEffect, useState, type ReactNode } from "react";
import { rollAway } from "./circle";
import { useSearchSlide } from "./searchSlide";
import { useQueryClient } from "@tanstack/react-query";
import { useDeleteUserVisit } from "@/api/visits";
import { router, Screen } from "../router";
import Button from "./Button";
import Sheet from "./Sheet";
import { friendlyError } from "./errors";
import { t } from "./i18n";
import { toast } from "./toast";

/**
 * Leaves for Today, undoing the check-in made on the way here, once you've said yes: it deletes it. One that was already
 * going stays: only this step is dropped, so nothing is asked. `visitId`: on Today, for a check-in with no coffee yet.
 */
export function Cancel({ visitId }: { visitId?: string }) {
  const queryClient = useQueryClient();
  const remove = useDeleteUserVisit();
  const [asking, setAsking] = useState(false);
  const made = !!visitId || !!queryClient.getQueryData<string[]>(["selected", "started"])?.length;
  const cancel = async () => {
    const started = visitId ? [visitId] : queryClient.getQueryData<string[]>(["selected", "started"]) ?? [];
    try {
      for (const id of started) {
        await remove.mutateAsync(id);
        queryClient.setQueryData<string[]>(["selected", "started"], (ids) => (ids ?? []).filter((x) => x !== id));
      }
    } catch (e) {
      setAsking(false); // or the message is hidden behind the sheet
      return toast(friendlyError(e as Error, t("Couldn't cancel your check-in. Try again.")), "error");
    }
    setAsking(false);
    if (!visitId) rollAway(router.home, true);
    if (started.length) toast(t("Check-in cancelled"));
  };
  return (
    <>
      <button type="button" className="step-cancel" onClick={() => (made ? setAsking(true) : cancel())} disabled={remove.isPending}>{t(made ? "cancel check-in" : "cancel")}</button>
      <Sheet open={asking} onClose={() => setAsking(false)} title={t("Cancel your check-in?")}>
        <p>{t("This will delete the check-in you just made, including the place and the people with you.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setAsking(false)}>{t("Keep it")}</Button>
          <Button variant="danger" loading={remove.isPending} onClick={cancel}>{t("Delete it")}</Button>
        </div>
      </Sheet>
    </>
  );
}

/**
 * One step of a check-in: a question, the three steps, then the buttons. The last ones stay in reach of the thumb.
 * `list`: the step shows its list, over the whole width. While the keyboard is up
 * the question and the circles make room for the results (ui/searchSlide.ts).
 * `back`: there's a screen before this one in the same step, so the last button returns to it instead of cancelling.
 */
export default function Step({ title, steps, children, foot, cancel, back, list }: { title: string; steps: ReactNode; children?: ReactNode; foot?: ReactNode; cancel?: boolean; back?: () => void; list?: boolean }) {
  const search = useSearchSlide(!!list);
  useEffect(() => { scrollTo(0, 0); }, [list]);
  return (
    <div {...search.props} className={`page flow step${list ? " step--list picker" : ""}`} data-searching={search.on || undefined}>
      <Screen options={{ pageTitle: title }} />
      <h1 className="step-title">{title}</h1>
      {steps}
      <div className="step-body">{children}</div>
      {foot || cancel || back ? (
        <div className="flow-foot step-foot">
          {foot}
          {back ? <button type="button" className="step-cancel" onClick={back}>{t("back")}</button> : cancel ? <Cancel /> : null}
        </div>
      ) : null}
    </div>
  );
}
