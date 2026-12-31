import { useMe } from "@/api/me";
import NinjaNote from "./NinjaNote";
/** The past-visit form used by "Add visit" and "Edit visit" (from the Calendar). */
import { useEffect, useRef } from "react";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { fr } from "date-fns/locale";
import { DAY_STARTS, dayOf } from "@/helpers/night";
import { useQueryClient } from "@tanstack/react-query";
import useStrings from "@/constants/strings";
import { router } from "../router";
import BigButton from "./BigButton";
import { Checkbox } from "./Field";
import { DayPick, TimePick } from "./Picks";
import PressButton from "./PressButton";
import Icon from "./Icon";
import PeopleRow from "./PeopleRow";
import SwipeRow from "./SwipeRow";
import { fromLocalInput, toLocalInput } from "./dates";
import { currentLang, t } from "./i18n";
import { placeName } from "./placePage";
import { toast } from "./toast";
import WhereField from "./WhereField";
import type { useVisitDraft } from "./visitDraft";

export default function VisitForm({ draft, submitLabel, busy, error, onSubmit, onCancel }: {
  draft: ReturnType<typeof useVisitDraft>;
  submitLabel: string;
  busy: boolean;
  error?: string;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { location, attendeeIds, drinks, date, setDate, isPrivate, setIsPrivate } = draft;
  // Removing is instant, so the toast can put it straight back.
  const removeDrink = (id: string) => {
    const before = queryClient.getQueryData<any[]>(["selected", "visit_drinks"]) ?? drinks;
    const gone = before.find((d: any) => d.id === id);
    queryClient.setQueryData(["selected", "visit_drinks"], before.filter((d: any) => d.id !== id));
    toast(gone?.drink?.name ?? t("Coffee removed"), "info", {
      label: t("Coffee removed"),
      action: { label: t("Undo"), run: () => queryClient.setQueryData(["selected", "visit_drinks"], before) },
    });
  };
  const openDrink = (editId?: string) => {
    queryClient.setQueryData(["selected", "date"], date.toString());
    queryClient.setQueryData(["selected", "drink"], editId ? drinks.find((d) => d.id === editId)?.drink ?? null : null);
    router.push(editId ? { pathname: "/visits/drink", params: { edit: editId } } : "/visits/drink");
  };
  // No place yet: said where it's picked, not down by the button.
  const noPlace = !!error && !location;
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => { if (noPlace) place.current?.querySelector("button")?.focus(); }, [noPlace]);
  const now = toLocalInput(new Date());
  const local = toLocalInput(date);
  // Never in the future: a later time today snaps back to now, with a note.
  const clamp = (d: Date) => {
    if (d.getTime() <= Date.now()) return d;
    toast(t("Pick a time that isn't in the future."), "error");
    return new Date();
  };
  const setDay = (v: string) => {
    if (!v) return;
    const to = clamp(fromLocalInput(`${v}T${local.slice(11)}`));
    // Its drinks move with it, at the same times.
    const days = differenceInCalendarDays(to, date);
    if (days) queryClient.setQueryData<any[]>(["selected", "visit_drinks"], (all) => (all ?? []).map((d) => (d.date ? { ...d, date: new Date(Math.min(+addDays(new Date(d.date), days), Date.now())).toISOString() } : d)));
    setDate(to);
  };
  const setTime = (v: string) => v && setDate(clamp(fromLocalInput(`${local.slice(0, 10)}T${v}`)));
  return (
    <form className="page visit-form" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate>
      <div className="vf-row vf-place-row" ref={place}>
        <PressButton className="vf-place" onClick={() => router.push("/search/places")} aria-label={getString("edit_visit.location.label")}>
          <span className={location ? "" : "muted"}>{location ? placeName({ id: location.id, name: location.name }) : getString("edit_visit.location.placeholder")}</span>
          <Icon name="caret-down" />
        </PressButton>
      </div>

      {noPlace ? <p className="field-error vf-note" role="alert">{error}</p> : null}

      <WhereField />

      <div className="vf-row vf-when">
        <DayPick value={local.slice(0, 10)} max={now.slice(0, 10)} onChange={setDay} />
        <TimePick value={local.slice(11)} onChange={setTime} />
      </div>

      {date.getHours() < DAY_STARTS ? <p className="field-hint vf-note">{t("Before 4 in the morning, it counts for %{day}.", { day: format(dayOf(date), "EEEE d", { locale: currentLang() === "fr" ? fr : undefined }) })}</p> : null}

      <PeopleRow userIds={attendeeIds} changeLabel={t("Change who was there")} />

      <div className="vf-drinks">
        {drinks.length ? (
          <ul className="vf-list">
            {drinks.map((d) => {
              const name = d.drink?.name ?? "";
              return (
                // The Calendar's rows, smaller: tap to edit, the bin (or a swipe) to remove.
                <SwipeRow key={d.id}
                  edit={{ label: t("Edit"), name: t("Edit %{name}", { name }), icon: "pen", run: () => openDrink(d.id) }}
                  remove={{ label: t("Delete"), name: t("Remove %{name}", { name }), icon: "trash", run: () => removeDrink(d.id) }}>
                  <div className="visit-row">
                    <span className="visit-row-time">{d.date ? <time>{format(new Date(d.date), "HH:mm")}</time> : null}</span>
                    <PressButton className="visit-row-body" onClick={() => openDrink(d.id)}>
                      <span className="visit-row-name">{name}</span>{d.to_go ? <span className="visit-row-sub">{t("to go")}</span> : null}
                    </PressButton>
                    <button type="button" className="visit-row-edit" aria-label={t("Remove %{name}", { name })} onClick={() => removeDrink(d.id)}><Icon name="trash" size={14} /></button>
                  </div>
                </SwipeRow>
              );
            })}
          </ul>
        ) : null}
        <PressButton className="slot" onClick={() => openDrink()}><Icon name="plus" /> {t("Add a coffee")}</PressButton>
      </div>

      <div className="vf-private">
        {me?.ninja ? <NinjaNote /> : <>
        <Checkbox label={getString("home.actions.location.hide_button")} icon={<Icon name="ninja" size={20} />} checked={isPrivate} onChange={setIsPrivate} />
        {isPrivate ? <p className="small">{getString("home.actions.location.hide_instructions")}</p> : null}
        </>}
      </div>

      <div className="flow-foot step-foot vf-foot">
        {error && !noPlace ? <p className="notice notice--error" role="alert">{error}</p> : null}
        <BigButton loading={busy} onClick={onSubmit}>{submitLabel}</BigButton>
        <button type="button" className="step-cancel" onClick={onCancel}>{getString("edit_visit.cancel")}</button>
      </div>
    </form>
  );
}
