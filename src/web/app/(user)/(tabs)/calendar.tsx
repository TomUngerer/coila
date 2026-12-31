import { dayOf, thisDay } from "@/helpers/night";
import { useEffect, useState, useMemo, type PointerEvent } from "react";
import { addDays, addWeeks, format, isSameDay, isSameMonth, isThisYear, startOfDay, startOfWeek, subDays, subMonths, subWeeks, setHours, setMinutes } from "date-fns";
import { fr } from "date-fns/locale";
import { useQueryClient } from "@tanstack/react-query";
import { useDeleteUserVisit, useUserVisitLatest, useUserVisitListByPeriod } from "@/api/visits";
import { useUserVisitStatsByPeriod } from "@/api/visits/visit_stats";
import { useTastes } from "@/api/tastes";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { router, Screen, useLocalSearchParams } from "../../../router";
import AvatarLinks from "../../../ui/AvatarLinks";
import CalendarIntro from "../../../ui/CalendarIntro";
import DayWheel from "../../../ui/DayWheel";
import Button from "../../../ui/Button";
import Sheet from "../../../ui/Sheet";
import { friendlyError } from "../../../ui/errors";
import { toast } from "../../../ui/toast";
import Rate from "../../../ui/Rate";
import SwipeRow from "../../../ui/SwipeRow";
import { useRemoveDrinks } from "../../../ui/useLogDrink";
import PressButton from "../../../ui/PressButton";
import Icon from "../../../ui/Icon";
import PlaceLink from "../../../ui/PlaceLink";
import { isAway, placeName } from "../../../ui/placePage";
import PlaceMark from "../../../ui/PlaceMark";
import { coming } from "../../../ui/coming";
import { useSwipe } from "../../../ui/swipe";
import { Empty, SkeletonList } from "../../../ui/State";
import { SkNumber } from "../../../ui/Skeleton";
import { at, single, t, coffeeWord, nf, currentLang } from "../../../ui/i18n";
import { pickVisit } from "../../../ui/visitDraft";


/** Calendar: one day at a time, with its visits and totals. */
export default function History() {
  const { userId } = useAuth();
  const { language, getString } = useStrings();
  const locale = language === "fr" ? fr : undefined;
  // The day is in the address, so coming back from editing a visit (or a refresh) is on that day: `day` when another
  // screen opened it, `on` when it was turned to here. Neither: today.
  const { day, on } = useLocalSearchParams<{ day?: string; on?: string }>();
  const today = +thisDay();
  const date = useMemo(() => {
    const d = new Date(`${day ?? on}T00:00:00`);
    return isNaN(+d) || +d > today ? new Date(today) : d;
  }, [day, on, today]);
  const { data, isPending } = useUserVisitListByPeriod(userId, date, "day");
  // The days a swipe away, ready before it. There's nothing after today.
  useUserVisitListByPeriod(userId, subDays(date, 1), "day");
  useUserVisitListByPeriod(userId, date < thisDay() ? addDays(date, 1) : date, "day");
  const visits: any[] = data?.visits ?? [];
  // Which days in the wheel have check-ins (a dot under the date): the months on either side of it.
  const { data: monthBefore } = useUserVisitListByPeriod(userId, subDays(date, 9), "month");
  const { data: monthAfter } = useUserVisitListByPeriod(userId, addDays(date, 9), "month");
  const logged = useMemo(() => new Set([...(monthBefore?.visits ?? []), ...(monthAfter?.visits ?? [])].map((v: any) => format(dayOf(v.timestamp), "yyyy-MM-dd"))), [monthBefore, monthAfter]);
  // Nothing logged, ever: how it works, instead of an empty day. (`latest` leaves out visits at home, hence the months.)
  const newest = useUserVisitLatest(userId), latest = newest.data;
  const isNew = !!latest && !latest.id && !logged.size;
  // Which side the new day comes in from.
  const [dir, setDir] = useState<"prev" | "next" | "none">("none");
  const go = (d: Date) => {
    const to = startOfDay(d > thisDay() ? thisDay() : d);
    if (isSameDay(to, date)) return;
    setDir(to < date ? "prev" : "next");
    router.setParams({ [day ? "day" : "on"]: day || !isSameDay(to, thisDay()) ? format(to, "yyyy-MM-dd") : null });
  };
  // Swiping the day under the wheel turns one day, the wheel's way: right for the day before, left for the day after.
  const swipe = useSwipe({ onPrev: () => go(subDays(date, 1)), onNext: () => go(addDays(date, 1)), canNext: !isSameDay(date, thisDay()) });
  const [deleting, setDeleting] = useState<any>(null);
  // What you've already said about a coffee at a café isn't asked again. As it was on opening the day, so an answer stays up.
  const tastes = useTastes(userId, 999).data;
  const [asOf, setAsOf] = useState<{ day: number; rated: Set<string> } | null>(null);
  if (tastes && asOf?.day !== +date) setAsOf({ day: +date, rated: new Set(tastes.map((x) => `${x.drink.id}@${x.location.id}`)) });
  const rated = asOf?.day === +date ? asOf.rated : null;
  // A visit and a drink have their own swipe (edit, delete).
  const onPointerDown = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest(".swipe-row")) swipe.handlers.onPointerDown(e); };
  // An empty day reads differently before your very first visit.
  const waiting = isPending || (visits.length === 0 && coming(newest));

  // Arrow keys move a day, like flipping pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (e.key === "ArrowLeft") go(subDays(date, 1));
      if (e.key === "ArrowRight" && !isSameDay(date, thisDay())) go(addDays(date, 1));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [date]);

  // Opened on a day from another screen (Me's recent activity): a way back, where the week arrows usually are.
  const opened = !!day && router.canGoBack();
  const recap = (of: Date) => router.push({ pathname: "/recap", params: { month: format(of, "yyyy-MM") } });
  // The first days of a month: the one that's just ended, looked back on.
  const ended = subMonths(thisDay(), 1), ready = isSameDay(date, thisDay()) && thisDay().getDate() <= 5 && (monthBefore?.visits ?? []).some((v: any) => isSameMonth(dayOf(v.timestamp), ended));
  const dayBefore = <button type="button" className="icon-btn" aria-label={t("Previous day")} onClick={() => go(subDays(date, 1))}><Icon name="angle-left" /></button>;

  return (
    <>
      <Screen options={{ headerShown: false, title: "Calendar" }} />
      <div className="cal-head">
        <div className="cal-bar">
          <div className="cal-nav page page--wide" data-opened={opened || undefined}>
            {opened
              ? <button type="button" className="icon-btn" aria-label={t("Back")} onClick={router.back}><Icon name="arrow-left" /></button>
              : <button type="button" className="icon-btn" aria-label={t("Previous week")} onClick={() => go(subWeeks(date, 1))}><Icon name="angles-left" /></button>}
            {opened ? <span /> : dayBefore}
            {/* The month opens its recap; the day turned to has a way back to today under it. */}
            <div className="cal-month" data-back={!isSameDay(date, thisDay()) || undefined}>
              <h1><button type="button" title={t("See this month's recap")} onClick={() => recap(date)}>{format(date, isThisYear(date) ? "MMMM" : "MMM y", { locale })} <Icon name="chart-simple" size={14} /><span className="sr-only">, {t("See this month's recap")}</span></button></h1>
              {!isSameDay(date, thisDay()) ? <button type="button" className="cal-today-pill" onClick={() => go(thisDay())}>{t("Back to today")}</button> : null}
            </div>
            {opened ? dayBefore : null}
            <button type="button" className="icon-btn" aria-label={t("Next day")} onClick={() => go(addDays(date, 1))} disabled={isSameDay(date, thisDay())}><Icon name="angle-right" /></button>
            {opened ? null : <button type="button" className="icon-btn" aria-label={t("Next week")} onClick={() => go(addWeeks(date, 1))} disabled={isSameDay(date, thisDay())}><Icon name="angles-right" /></button>}
          </div>
        </div>
        <div className="page page--wide">
          <DayWheel date={date} onChange={go} locale={locale} logged={logged} />
        </div>
      </div>

      <div className="page page--wide cal slab">
        <div className="split swipe-zone" {...swipe.handlers} onPointerDown={onPointerDown} data-dragging={swipe.dragging || undefined}>
          <div className="swipe-move" style={{ transform: swipe.dx ? `translateX(${swipe.dx}px)` : undefined, opacity: swipe.dx ? 1 - Math.min(Math.abs(swipe.dx) / 400, 0.4) : undefined }}>
          <div className="stack cal-day" key={date.toDateString()} data-dir={dir}>
            <h2 className="sr-only">{format(date, "EEEE d MMMM", { locale })}</h2>
            {ready ? <PressButton className="slot cal-recap" onClick={() => recap(ended)}><Icon name="chart-simple" /> {t("Your recap for %{month} is ready", { month: format(ended, "MMMM", { locale }) })}</PressButton> : null}
            {waiting ? <SkeletonList rows={2} /> : visits.length === 0 ? isNew ? <CalendarIntro /> : (
              <Empty icon={<Icon name="calendar" regular size={28} />} title={t("Nothing logged this day.")}>{t("Forgot to check in? Add your visit below.")}</Empty>
            ) : visits.map((v) => <Visit key={v.id} visit={v} rated={rated} onDelete={() => setDeleting(v)} />)}
            {waiting ? null : <AddVisit date={date} />}
          </div>
          </div>
          <aside className="stack">
            {userId ? (
              <div className="grid grid--2 cal-totals">
                <Totals userId={userId} date={date} type="day" />
                <Totals userId={userId} date={date} type="week" />
              </div>
            ) : null}
          </aside>
        </div>
      </div>
      <DeleteVisit visit={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

/** Asks before a visit goes, as its edit screen does. */
function DeleteVisit({ visit, onClose }: { visit: any; onClose: () => void }) {
  const { getString } = useStrings();
  const remove = useDeleteUserVisit();
  const destroy = async () => {
    try {
      await remove.mutateAsync(visit.id);
      toast(t("Visit deleted"));
    } catch (e) {
      toast(friendlyError(e as Error, t("Couldn't delete the visit.")), "error");
    }
    onClose();
  };
  return (
    <Sheet open={!!visit} onClose={onClose} title={getString("edit_visit.delete.title")}>
      <p>{getString("edit_visit.delete.subtitle")} {t("Its coffees will be deleted too.")}</p>
      <div className="btn-row">
        <Button variant="light" press={onClose}>{getString("edit_visit.delete.cancel")}</Button>
        <Button variant="danger" loading={remove.isPending} onClick={destroy}>{getString("edit_visit.delete.delete")}</Button>
      </div>
    </Sheet>
  );
}

/** The visits whose runs are open, so they still are on the way back from a coffee. */
const unfolded = new Set<string>();
function Visit({ visit, rated, onDelete }: { visit: any; rated: Set<string> | null; onDelete: () => void }) {
  const queryClient = useQueryClient();
  // In the order you had them, like the visits.
  const drinks = [...(visit.drinks ?? [])].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  /** Opens the visit to edit it; with a drink, that drink alone, which saves by itself and comes back here. */
  const edit = (one?: any) => {
    pickVisit(queryClient, visit, one);
    router.push(one ? { pathname: "/visits/drink", params: { edit: one.id, visit: visit.id } } : `/visits/${visit.id}/edit`);
  };
  const remove = useRemoveDrinks();
  const name = visit.location ? placeName(visit.location) : t("Somewhere");
  // The same coffee several times in a row is one row: "Espresso x4". Tapped, it opens into single coffees.
  const [expanded, setOpen] = useState(() => unfolded.has(visit.id));
  const setExpanded = (on: boolean) => { if (on) unfolded.add(visit.id); else unfolded.delete(visit.id); setOpen(on); };
  const runs = drinks.reduce((acc: any[][], d: any) => {
    const prev = acc[acc.length - 1];
    if (prev && prev[0].drink_id === d.drink_id && !prev[0].to_go === !d.to_go) prev.push(d);
    else acc.push([d]);
    return acc;
  }, []);
  // Each kind of coffee once, under its last row here; "away" isn't a place to like one at.
  const ask = !rated || !visit.location || isAway(visit.location) ? [] : [...new Map(drinks.map((d: any) => [d.drink_id, d])).values()].filter((d: any) => !rated.has(`${d.drink_id}@${visit.location.id}`));
  return (
    <SwipeRow as="div"
      edit={{ label: t("Edit"), name: t("Edit the visit to %{place} at %{time}", { place: name, at: at(name), time: format(new Date(visit.timestamp), "HH:mm") }), icon: "pen", run: () => edit() }}
      remove={{ label: t("Delete"), name: t("Delete the visit to %{place}", { place: name, at: at(name) }), icon: "trash", run: onDelete, asks: true }}>
    <article className="visit">
      <header className="visit-head">
        <div className="visit-time">
          <time>{format(new Date(visit.timestamp), currentLang() === "fr" ? "H' h 'mm" : "HH:mm")}</time>
          {visit.is_private ? <span className="visit-private" title={t("Private visit")}><Icon name="ninja" size={18} label={t("Private visit")} /></span> : null}
        </div>
        <h3 className="visit-name">{visit.location ? <><PlaceLink id={visit.location.id}>{name}</PlaceLink> <PlaceMark id={visit.location.id} tick={false} /></> : name}</h3>
      </header>
      {visit.attendees?.length ? <div className="visit-with"><span className="muted small">{t("with")}</span><AvatarLinks userIds={visit.attendees} size={32} /></div> : null}
      {drinks.length ? (
        <>
          <ul className="visit-drinks">
            {(expanded ? drinks.map((d: any) => [d]) : runs).map((run: any[]) => {
              const d = run[0];
              const ts = run.map((x: any) => new Date(x.timestamp).getTime());
              // First and last time, one above the other; a drink with no time has none.
              const times = d.timestamp ? [...new Set([Math.min(...ts), Math.max(...ts)].map((x) => format(new Date(x), "HH:mm")))] : [];
              const several = run.length > 1;
              return (
                <SwipeRow key={d.id}
                  // A group has nothing to edit as a whole: its arrow shows each drink. Removing it removes them all.
                  edit={several ? undefined : { label: t("Edit"), name: t("Edit %{drink}", { drink: d.name }), icon: "pen", run: () => edit(d) }}
                  remove={{ label: t(several ? "Delete all" : "Delete"), name: several ? t("Delete all %{n} %{drink}", { n: run.length, drink: d.name }) : t("Delete %{drink}", { drink: d.name }), icon: "trash", run: () => remove(visit.id, run) }}>
                  {/* The whole row: a run opens into its coffees, one coffee opens to be corrected. */}
                  <PressButton className="visit-row" onClick={() => (several ? setExpanded(true) : edit(d))} aria-expanded={several ? false : undefined}>
                    <span className="visit-row-time">{times.map((x) => <time key={x}>{x}</time>)}</span>
                    <span className="visit-row-body">
                      <span className="visit-row-name">{d.name}</span>
                      <span className="visit-row-sub">{several ? <span className="sr-only">x{run.length} </span> : null}{[d.type?.name, d.to_go && t("to go")].filter(Boolean).join(" · ")}</span>
                    </span>
                    {several ? <span className="visit-row-edit visit-row-times" aria-hidden="true"><b>x{run.length}</b><Icon name="chevron-down" size={15} /></span> : null}
                  </PressButton>
                </SwipeRow>
              );
            })}
          </ul>
          {ask.length ? <div className="rates">{ask.map((d: any) => <div key={d.drink_id}>{ask.length > 1 || runs.length > 1 ? <b>{d.name}</b> : null}<Rate drink={Number(d.drink_id)} place={Number(visit.location.id)} name={d.name} /></div>)}</div> : null}
          {/* Tapping the row opens a run; this closes it again. */}
          {expanded && runs.length < drinks.length ? (
            <button type="button" className="link small visit-expand" onClick={() => setExpanded(false)}>{t("Hide")}</button>
          ) : null}
        </>
      ) : <p className="muted small">{t("No coffees logged.")}</p>}
      <button type="button" className="visit-edit" onClick={() => edit()} aria-label={t("Edit the visit to %{place} at %{time}", { place: name, at: at(name), time: format(new Date(visit.timestamp), "HH:mm") })}>{t("edit")} <Icon name="pen" size={12} /></button>
    </article>
    </SwipeRow>
  );
}

function AddVisit({ date }: { date: Date }) {
  const queryClient = useQueryClient();
  const add = () => {
    queryClient.setQueryData(["selected", "location"], null);
    queryClient.setQueryData(["selected", "users"], []);
    queryClient.setQueryData(["selected", "drink"], null);
    queryClient.setQueryData(["selected", "visit_drinks"], []);
    // A likely start, not midnight: now for today, 10:00 for a past day.
    const start = isSameDay(date, thisDay()) ? new Date() : setMinutes(setHours(startOfDay(date), 10), 0);
    queryClient.setQueryData(["selected", "date"], start.toString());
    router.push("/visits/new");
  };
  return <PressButton className="slot cal-add" onClick={add}><Icon name="plus" /> {t("Add a visit")}</PressButton>;
}

function Totals({ userId, date, type }: { userId: string; date: Date; type: "day" | "week" }) {
  const { getString, language } = useStrings();
  const locale = language === "fr" ? fr : undefined;
  // "Aujourd'hui" / "Cette semaine" only when that's true; otherwise name the day or week.
  const title =
    type === "day"
      ? isSameDay(date, thisDay()) ? getString("history.today") : format(date, "EEEE d", { locale })
      : isSameDay(startOfWeek(date, { weekStartsOn: 1 }), startOfWeek(thisDay(), { weekStartsOn: 1 }))
        ? getString("history.this_week")
        : t("Week of %{d}", { d: format(startOfWeek(date, { weekStartsOn: 1 }), "d MMM", { locale }) });
  const { data, isPending } = useUserVisitStatsByPeriod(userId, date, type);
  return (
    <section className={`total total--${type}`}>
      <h2>{title}</h2>
      <dl>
        <div><dt>{coffeeWord(isPending ? 2 : data?.totalDrinks ?? 0)}</dt><dd>{isPending ? <SkNumber /> : nf(data?.totalDrinks ?? 0)}</dd></div>
        <div><dt>{t(single(data?.totalUniqueLocations ?? 0) ? "place" : "places")}</dt><dd>{isPending ? <SkNumber /> : nf(data?.totalUniqueLocations ?? 0)}</dd></div>
      </dl>
    </section>
  );
}
