import { useLocationOpeningHours } from "@/api/locations/location_hours";
import { addDays, format } from "date-fns";
import { fr } from "date-fns/locale";
import { currentLang, t } from "./i18n";
import { openNow } from "./openNow";
import { time } from "./time";

/** "Open until 23:00", "Closed · opens at 18:00", or nothing when we don't know the hours. `closed`: only said when it isn't open. */
export default function OpenStatus({ locationId, closed }: { locationId: number; closed?: boolean }) {
  const { data } = useLocationOpeningHours(locationId as any);
  if (!data?.length) return null;
  const { open, at, inDays = 0 } = openNow(data as any);
  if (closed && open) return null;
  return <span className="open-now" data-open={open || undefined}>{open ? t("Open until %{time}", { time: time(at!) }) : at ? (inDays === 0 ? t("Closed, opens at %{time}", { time: time(at) }) : inDays === 1 ? t("Closed, opens tomorrow at %{time}", { time: time(at) }) : t("Closed, opens %{day} at %{time}", { day: format(addDays(new Date(), inDays), "EEEE", { locale: currentLang() === "fr" ? fr : undefined }), time: time(at) })) : t("Closed now")}</span>;
}
