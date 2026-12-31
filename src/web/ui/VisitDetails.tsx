import { useState } from "react";
import { useMyVisitDetails } from "@/api/visits/visit_stats";
import { router } from "../router";
import Button from "./Button";
import Sheet from "./Sheet";
import { ErrorNotice, SkeletonList } from "./State";
import { coffees, t } from "./i18n";
import { DrinkRow, LocationRow, UserRow } from "./rows";

export type Which = "places" | "drinks" | "mates";
const TITLE = { places: "Places", drinks: "Coffees", mates: "Friends" };
/** More than this waits for "Show all". */
const FIRST = 10;

/** What's behind one of the profile's three figures, for the period on screen (`label`). Tapping a row opens its page. */
export default function VisitDetails({ which, onClose, date, period, label }: { which: Which | null; onClose: () => void; date: Date; period: "day" | "week" | "month" | "total"; label: string }) {
  return (
    <Sheet open={!!which} onClose={onClose} title={which ? `${t(TITLE[which])} · ${label}` : ""}>
      {which ? <List which={which} onClose={onClose} date={date} period={period} /> : null}
    </Sheet>
  );
}

function List({ which, onClose, date, period }: { which: Which; onClose: () => void; date: Date; period: "day" | "week" | "month" | "total" }) {
  const { data, error, refetch } = useMyVisitDetails(date, period, true);
  const [all, setAll] = useState(false);
  if (!data) return error ? <ErrorNotice error={error} retry={refetch} /> : <SkeletonList rows={3} />;
  const open = (path: string) => { onClose(); router.push(path); };
  const n = data[which].length, some = <T,>(rows: T[]) => (all ? rows : rows.slice(0, FIRST));
  return (
    <div className="slab people stat-list">
      <ul className="list list--stack">
        {which === "places" ? some(data.places).map((l) => <li key={l.id}><LocationRow location={l} note={t(l.times === 1 ? "once" : "%{n} times", { n: l.times })} press onClick={() => open(`/places/${l.id}`)} /></li>)
          : which === "drinks" ? some(data.drinks).map((d) => <li key={d.id}><DrinkRow drink={d} value={coffees(d.times)} press onClick={() => open(`/drinks/${d.id}`)} /></li>)
          : some(data.mates).map((u) => <li key={u.user_id}><UserRow user={{ ...u, f_name: t(u.times === 1 ? "%{n} time out together" : "%{n} times out together", { n: u.times }) }} follow={false} press onClick={() => open(`/@${u.username}`)} /></li>)}
      </ul>
      {n > FIRST && !all ? <Button variant="light" block onClick={() => setAll(true)}>{t("Show all (%{n})", { n })}</Button> : null}
    </div>
  );
}
