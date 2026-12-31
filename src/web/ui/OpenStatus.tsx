import { useLocationOpeningHours } from "@/api/locations/location_hours";
import { t } from "./i18n";
import { openNow } from "./openNow";
import { time } from "./time";

/** "Open until 23:00", "Closed · opens at 18:00", or nothing when we don't know the hours. `closed`: only said when it isn't open. */
export default function OpenStatus({ locationId, closed }: { locationId: number; closed?: boolean }) {
  const { data } = useLocationOpeningHours(locationId as any);
  if (!data?.length) return null;
  const { open, at } = openNow(data as any);
  if (closed && open) return null;
  return <span className="open-now" data-open={open || undefined}>{open ? t("Open until %{time}", { time: time(at!) }) : at ? t("Closed, opens at %{time}", { time: time(at) }) : t("Closed now")}</span>;
}
