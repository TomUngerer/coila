import useStrings from "@/constants/strings"
import { useAuth } from "@/providers/AuthProvider"
import { api, q } from "@/lib/convex"
import { periodBounds } from "."
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { format } from "date-fns"


export type VisitCountInfo = {
  id: number;
  count: number;
};

export type DrinkConsumptionInfo = {
  id: number;
  count: number;
};

export type formatVisitStatsProps = {
  totalAttendees: number;
  totalDrinks: number;
  totalUniqueDrinks: number;
  totalLocations: number;
  totalUniqueLocations: number;
  totalVisits: number;
  mostFrequentLocation: {
    id: string;
    name: string;
  } | null;
  mostFrequentDrink: {
    id: string;
    name: string;
  } | null;
  visitedLocationIds: number[];
  visitedLocations: VisitCountInfo[];
  consumedDrinkIds: number[];
  consumedDrinks: DrinkConsumptionInfo[];
}

const defaultStats: formatVisitStatsProps = {
  totalAttendees: 0,
  totalDrinks: 0,
  totalUniqueDrinks: 0,
  totalLocations: 0,
  totalUniqueLocations: 0,
  totalVisits: 0,
  mostFrequentLocation: null,
  mostFrequentDrink: null,
  visitedLocationIds: [],
  visitedLocations: [],
  consumedDrinkIds: [],
  consumedDrinks: [],
}

export const useUserVisitStats = (userId: string | null) => {
  return useQuery({
    queryKey: ["user_visit_stats", userId],
    queryFn: async () => ((await q(api.visits.visitStats, { userId: userId as any })) ?? defaultStats) as formatVisitStatsProps,
    enabled: !!userId,
  })
}

export const useUserVisitCount = (userId: string) => {
  return useQuery({
    queryKey: ["user_visit_count", userId],
    queryFn: () => q(api.visits.visitCount, { userId: userId as any }),
    enabled: !!userId,
  })
}

export const useUserVisitStatsByPeriod = (
  userId: string | null,
  date: Date,
  period: "day" | "week" | "month" | "year"
) => {
  const { start, end } = periodBounds(date, period)
  return useQuery({
    queryKey: [
      "user_visit_stats",
      userId,
      period === "day"
        ? format(date, "dd/MM/yyyy")
        : period === "week"
        ? { weekStart: start, weekEnd: end }
        : period === "month"
        ? format(date, "MM/yyyy")
        : format(date, "yyyy"),
    ],
    queryFn: async () =>
      ((await q(api.visits.visitStatsByPeriod, { userId: userId as any, start: start.getTime(), end: end.getTime() })) ?? defaultStats) as formatVisitStatsProps,
    enabled: !!userId && !!date,
    // Swiping between periods keeps the last numbers up until the next ones arrive.
    placeholderData: keepPreviousData,
  })
}

export type VisitDetails = { places: any[]; drinks: any[]; mates: { user_id: string; username: string; editor: boolean; times: number }[] }

/** What's behind your own figures for that period, once `on`. Under the same key as them, so what refreshes one refreshes the other. */
export const useMyVisitDetails = (date: Date, period: "day" | "week" | "month" | "total", on: boolean) => {
  const { userId } = useAuth()
  const { language } = useStrings()
  const range = period === "total" ? {} : (({ start, end }) => ({ start: start.getTime(), end: end.getTime() }))(periodBounds(date, period))
  return useQuery({
    queryKey: ["user_visit_stats", userId, "details", range, language],
    queryFn: () => q(api.visits.myDetails, { ...range, language }) as Promise<VisitDetails>,
    enabled: !!userId && on,
  })
}
