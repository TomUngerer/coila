import { thisDay } from "@/helpers/night";
import { useUserVisitStatsByPeriod } from "@/api/visits/visit_stats";

const STATES: { coffees: number; icon: string; mirrored?: boolean }[] = [
  { coffees: 6, icon: "person-running" },
  { coffees: 4, icon: "person-dancing", mirrored: true },
  { coffees: 2, icon: "person-dancing" },
  { coffees: 0, icon: "person-walking" },
];

/** The menu's stick man: the more coffees you've had today, the harder he finds it to stay put. */
export function useStickMan(userId: string) {
  const { data: today } = useUserVisitStatsByPeriod(userId, thisDay(), "day");
  return STATES.find((s) => (today?.totalDrinks ?? 0) >= s.coffees)!;
}
