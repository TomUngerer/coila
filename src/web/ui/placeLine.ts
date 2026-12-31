import { useNearbyLocations } from "@/api/locations/nearby_locations";
import { howFar } from "./i18n";

/** "1,2 km · 12 rue Paradis": how far a place is, when the phone already says where it is, and its street. `at`: the one you're in. */
export function usePlaceLine(at?: unknown) {
  const { data: near, isDefault } = useNearbyLocations(Infinity, false);
  return (id: unknown, address?: string | null) => {
    const p = ((near ?? []) as any[]).find((l) => Number(l.id) === Number(id));
    return [!p || isDefault || p.distance == null || Number(id) === Number(at) ? null : howFar(p.distance), p?.address ?? address].filter(Boolean).join(" · ");
  };
}
