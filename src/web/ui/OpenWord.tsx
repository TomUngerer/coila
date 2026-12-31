import { t } from "./i18n";
import { openNow, type Hours } from "./openNow";

/** "Open · " or "Closed · " before what a row says about a place, when its hours are known. */
export default function OpenWord({ hours }: { hours?: Hours[] }) {
  if (!hours?.length) return null;
  const { open } = openNow(hours);
  return <><span className="open-now" data-open={open || undefined}>{t(open ? "Open" : "Closed")}</span> · </>;
}
