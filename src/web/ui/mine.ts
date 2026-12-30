import { useCallback, useMemo } from "react";
import { useMeBeenLocationsList } from "@/api/been/locations";
import { useMeDislikedLocationsList } from "@/api/dislikes/locations";
import { useMeFavouriteLocationsList } from "@/api/favourites/locations";
import { useUserVisitStats } from "@/api/visits/visit_stats";
import { useAuth } from "@/providers/AuthProvider";

/** Explore's filter on your own marks: liked, not for you, been there (or had it). */
export type Mine = "liked" | "not" | "done";
export const isMine = (x: unknown): x is Mine => x === "liked" || x === "not" || x === "done";

/** The ids behind each mark. A coffee is only had or not: liking one is about a café's (api/tastes). */
export function useMine(kind: "drinks" | "locations"): Record<Mine, Set<number>> {
  const { userId } = useAuth();
  const { data: likedPlaces } = useMeFavouriteLocationsList();
  const { data: notPlaces } = useMeDislikedLocationsList();
  const { data: been } = useMeBeenLocationsList();
  const { data: stats } = useUserVisitStats(userId);
  return useMemo(() => {
    const set = (ids?: readonly (number | string)[]) => new Set((ids ?? []).map(Number));
    return kind === "drinks"
      ? { liked: set(), not: set(), done: set(stats?.consumedDrinkIds) }
      : { liked: set(likedPlaces), not: set(notPlaces), done: set(been ? [...been.ticked, ...been.visited] : []) };
  }, [kind, likedPlaces, notPlaces, been, stats]);
}

/** How often you have a coffee, for the picker. `isLoading` until that's known, so no row moves under your thumb. */
export function useDrinkRank() {
  const { userId } = useAuth();
  const stats = useUserVisitStats(userId);
  const counts = useMemo(() => new Map((stats.data?.consumedDrinks ?? []).map((d) => [Number(d.id), Number(d.count)])), [stats.data]);
  // 0 to 1, never quite 1.
  const rank = useCallback((id: number) => 1 - 1 / ((counts.get(id) ?? 0) + 1), [counts]);
  return { rank, isLoading: stats.isLoading };
}
