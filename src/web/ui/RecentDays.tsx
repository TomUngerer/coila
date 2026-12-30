import { dayOf, thisDay } from "@/helpers/night";
import { useMemo, type ReactNode } from "react";
import { format, isSameDay, subDays, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { useUserVisitListByPeriod } from "@/api/visits";
import useStrings from "@/constants/strings";
import { useAuth } from "@/providers/AuthProvider";
import { Link } from "../router";
import { coffeeWord, nf, t } from "./i18n";

const MAX = 5;

/** The last days out, from this month and the one before: places and coffees. Your own open their day in the Calendar;
 *  someone else's are only read (and leave out their private visits: the server does), and the days you were out together are
 *  marked: they added you to their visit, or you added them to yours. */
export default function RecentDays({ userId, own = true }: { userId: string; own?: boolean }) {
  const { language } = useStrings();
  const locale = language === "fr" ? fr : undefined;
  // The Calendar's own monthly lists, so they're often on the phone already.
  const now = thisDay();
  const { data: month } = useUserVisitListByPeriod(userId, now, "month");
  const { data: before } = useUserVisitListByPeriod(userId, subMonths(now, 1), "month");
  const { userId: me } = useAuth();
  const { data: mine } = useUserVisitListByPeriod(own ? userId : me, now, "month");
  const { data: mineBefore } = useUserVisitListByPeriod(own ? userId : me, subMonths(now, 1), "month");
  const days = useMemo(() => {
    const keyOf = (v: any) => format(dayOf(v.timestamp), "yyyy-MM-dd");
    const together = new Set(own ? [] : [
      ...[...(before?.visits ?? []), ...(month?.visits ?? [])].filter((v: any) => v.attendees?.includes(me)),
      ...[...(mineBefore?.visits ?? []), ...(mine?.visits ?? [])].filter((v: any) => v.attendees?.includes(userId)),
    ].map(keyOf));
    const byDay = new Map<string, any[]>();
    for (const v of [...(before?.visits ?? []), ...(month?.visits ?? [])]) {
      const key = keyOf(v);
      byDay.set(key, [...(byDay.get(key) ?? []), v]);
    }
    return [...byDay].sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, MAX).map(([key, visits]) => ({
      key,
      withYou: together.has(key),
      at: new Date(`${key}T12:00:00`),
      places: new Set(visits.map((v) => v.location?.id)).size,
      drinks: visits.reduce((n, v) => n + (v.drinks?.length ?? 0), 0),
    }));
  }, [month, before, mine, mineBefore, me, userId, own]);
  // Both months first, or the older days would show up and then be pushed down.
  if (!month || !before || !days.length) return null;
  return (
    <section className="recent" aria-labelledby="recent-title">
      <h2 id="recent-title">{t("Recent activity")}</h2>
      <ul>
        {days.map((d) => (
          <li key={d.key}>
            <Row href={own ? `/calendar?day=${d.key}` : undefined} withYou={d.withYou}>
              <time className="visit-row-time" dateTime={d.key}><b>{format(d.at, "d")}</b>{format(d.at, "MMM", { locale })}</time>
              <span className="visit-row-body">
                <span className="visit-row-name recent-day">{isSameDay(d.at, now) ? t("Today") : isSameDay(d.at, subDays(now, 1)) ? t("Yesterday") : format(d.at, "EEEE", { locale })}{d.withYou ? <span className="recent-with">{t("with you")}</span> : null}</span>
                <span className="visit-row-sub">{d.places === 1 ? t("1 place") : t("%{n} places", { n: d.places })}</span>
              </span>
              <span className="visit-row-time recent-units"><b>{nf(d.drinks)}</b>{coffeeWord(d.drinks)}</span>
            </Row>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({ href, withYou, children }: { href?: string; withYou?: boolean; children: ReactNode }) {
  return href ? <Link href={href} className="visit-row">{children}</Link> : <div className="visit-row" data-with-you={withYou || undefined}>{children}</div>;
}
