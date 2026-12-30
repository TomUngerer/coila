import { useSetSelectedLocation } from "@/api/selected";
import { router, useLocalSearchParams } from "../../../router";
import { LocationPicker } from "../../../ui/pickers";

/** Pick a location for a past visit or a crawl. */
export default function SearchLocations() {
  const select = useSetSelectedLocation();
  const { includeHome } = useLocalSearchParams<{ includeHome?: string }>();
  return (
    <div className="page picker">
      <LocationPicker home={includeHome !== "isFalse"} onPick={(l) => { select(l); router.back(); }} />
    </div>
  );
}
