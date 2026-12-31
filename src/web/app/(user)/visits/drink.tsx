import { useEffect, useMemo, useState } from "react";
import { addDays, addMinutes, format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useSelectedDateQuery, useSelectedDrinkQuery, useSelectedLocationQuery, useSelectedVisitDrinksQuery } from "@/api/selected";
import { useSaveVisitDrinks } from "@/api/visit_drinks";
import useStrings from "@/constants/strings";
import { router, useLocalSearchParams, Screen } from "../../../router";
import BigButton from "../../../ui/BigButton";
import SitGo from "../../../ui/SitGo";
import Icon from "../../../ui/Icon";
import { TimePick } from "../../../ui/Picks";
import { fromLocalInput, toLocalInput } from "../../../ui/dates";
import { friendlyError } from "../../../ui/errors";
import { t } from "../../../ui/i18n";
import { toast } from "../../../ui/toast";
import { newId } from "../../../ui/newId";
import { hasPage } from "../../../ui/placePage";

/**
 * When a new drink was probably had: after the last one, by the same gap as between the
 * last two (15 min to 2 h), else 30 min; the first one at the visit's start. Not before
 * the start, not in the future.
 */
function nextTime(start: Date, drinks: { date: string }[]): Date {
  const times = drinks.map((x) => new Date(x.date)).filter((x) => !Number.isNaN(+x));
  let at = start;
  if (times.length) {
    const last = times[times.length - 1];
    const gap = times.length > 1 ? Math.min(120, Math.max(15, Math.round((+last - +times[times.length - 2]) / 60000))) : 30;
    at = addMinutes(last, gap);
  }
  if (at < start) at = start;
  const now = new Date();
  return at > now ? (start > now ? start : now) : at;
}

/** One drink for the visit being added or edited; saved with the visit. Opened straight from the Calendar (`visit`), it saves by itself. */
export default function NewVisitDrink() {
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const { data: picked } = useSelectedDateQuery();
  const { data: drink } = useSelectedDrinkQuery();
  const { data: list } = useSelectedVisitDrinksQuery();
  const { edit, visit } = useLocalSearchParams<{ edit?: string; visit?: string }>();
  const save = useSaveVisitDrinks();
  const editing: any = edit ? ((list as any[]) ?? []).find((x: any) => x.id === edit) : null;
  // Opened in a new tab: which coffee it was isn't known here, but its visit is.
  const lost = !!visit && !!edit && !editing;
  useEffect(() => { if (lost) router.replace(`/visits/${visit}/edit`); }, [lost]);
  // When the visit starts (its day and time).
  const start = useMemo(() => (picked ? new Date(picked as any) : new Date()), [picked]);
  // The drinks already on the visit, in order; a new one follows on from the last.
  const others = useMemo(() => ((list as any[]) ?? []).filter((x: any) => x.id !== editing?.id).sort((a: any, b: any) => +new Date(a.date) - +new Date(b.date)), [list, editing?.id]);
  const last: any = others[others.length - 1] ?? null;
  const [date, setDate] = useState(() => (editing?.date ? new Date(editing.date) : nextTime(start, others)));
  const [toGo, setToGo] = useState(!!editing?.to_go);
  // At home or away, a coffee is neither.
  const { data: place } = useSelectedLocationQuery();
  const atCafe = !!place && hasPage(Number(place.id));
  const [error, setError] = useState("");
  // Adding: the same as last time until you pick another.
  const d: any = drink ?? (!editing ? last?.drink : null) ?? null;

  const submit = async () => {
    if (!d) return setError(getString("edit_drink.drink.error"));
    const row = { id: editing?.id ?? newId(), drink: { id: d.id, name: d.name }, date: date.toString(), to_go: atCafe && toGo };
    const rows = (list as any[]) ?? [];
    const next = editing ? rows.map((x: any) => (x.id === editing.id ? row : x)) : [...rows, row];
    if (visit && editing) {
      setError("");
      try {
        await save.mutateAsync({ visitId: visit, drinks: next.map((x: any) => ({ id: x.id, drink_id: Number(x.drink.id), timestamp: new Date(x.date ?? start).toISOString(), to_go: !!x.to_go })) });
      } catch (e) {
        return setError(friendlyError(e as Error, t("Couldn't save. Try again.")));
      }
      // What was picked is dropped once the Calendar shows (carry.ts), not under your eyes.
      toast(t("Coffee updated"));
      return router.back();
    }
    queryClient.setQueryData(["selected", "visit_drinks"], next);
    queryClient.setQueryData(["selected", "drink"], null);
    router.back();
  };
  // Only the time is picked: on the visit's day, or the next one when it's earlier than
  // the visit's start (00:30 after a 22:00 start is after midnight). Never in the future.
  const onTime = (v: string) => {
    let at = fromLocalInput(`${toLocalInput(start).slice(0, 10)}T${v}`);
    if (at < start) at = addDays(at, 1);
    if (at.getTime() > Date.now()) { setError(t("Pick a time that isn't in the future.")); return setDate(new Date(Math.max(Date.now(), +start))); }
    setError("");
    setDate(at);
  };
  return (
    <>
    {editing ? <Screen options={{ title: t("Edit coffee") }} /> : null}
    <form className="page visit-form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <div className="vf-row vf-place-row">
        <button type="button" className="vf-place" aria-label={`${getString("edit_drink.drink.label")} ${d?.name ?? ""}`} onClick={() => router.push("/search/drinks")}>
          <span className={d ? "" : "muted"}>{d?.name ?? getString("edit_drink.drink.placeholder")}</span>
          <Icon name="caret-down" />
        </button>
      </div>

      <div className="vf-row vf-when">
        <span className="vf-pick" aria-disabled="true">
          <span>{format(date, "dd/MM/yyyy")}</span><Icon name="chevron-down" size={14} />
        </span>
        <TimePick value={toLocalInput(date).slice(11)} onChange={onTime} />
      </div>

      {atCafe ? <SitGo toGo={toGo} onChange={setToGo} /> : null}

      <div className="flow-foot step-foot vf-foot">
        {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
        <BigButton loading={save.isPending} onClick={submit}>{getString(editing ? "edit_drink.button" : "edit_drink.title")}</BigButton>
        <button type="button" className="step-cancel" onClick={() => router.back()}>{getString("edit_drink.cancel")}</button>
      </div>
    </form>
    </>
  );
}
