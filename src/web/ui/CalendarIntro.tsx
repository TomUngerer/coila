import Icon from "./Icon";
import { t } from "./i18n";

/** How the calendar works, in place of "Nothing logged" until there's a first visit. */
export default function CalendarIntro() {
  return (
    <section className="cal-intro">
      <h3>{t("Your coffees, day by day")}</h3>
      <ul>
        <li><span aria-hidden="true"><Icon name="location-dot" size={18} /></span>{t("Every check-in and coffee appears here automatically. Days with activity get a dot.")}</li>
        <li><span aria-hidden="true"><Icon name="calendar" regular size={18} /></span>{t("Swipe through the days at the top, or tap one.")}</li>
        <li><span aria-hidden="true"><Icon name="plus" size={18} /></span>{t("Forgot to check in? Open that day and add your visit.")}</li>
      </ul>
    </section>
  );
}
