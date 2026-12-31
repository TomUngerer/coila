/** The past-visit form's state: what the picker screens selected, plus date and privacy. */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelectedLocationQuery, useSelectedUsersQuery, useSelectedVisitDrinksQuery } from "@/api/selected";

export function useVisitDraft(initialDate: Date) {
  const { data: location } = useSelectedLocationQuery();
  const { data: users } = useSelectedUsersQuery();
  const { data: drinks } = useSelectedVisitDrinksQuery();
  const [date, setDate] = useState(initialDate);
  useEffect(() => setDate(initialDate), [initialDate.getTime()]);
  const [isPrivate, setIsPrivate] = useState(false);
  const ids = ((users as any[]) ?? []).map((u: any) => (typeof u === "string" ? u : u?.user_id ?? u?.id)).filter(Boolean);
  return { location: location ?? null, attendeeIds: ids, drinks: ((drinks as any[]) ?? []).filter((d: any) => d?.drink), date, setDate, isPrivate, setIsPrivate };
}

/** Puts a saved visit in the form, or one of its coffees (`one`). `editing` says whose picks these are, so the form never saves an empty one over it. */
export function pickVisit(queryClient: ReturnType<typeof useQueryClient>, visit: any, one?: any) {
  const set = (k: string, v: unknown) => queryClient.setQueryData(["selected", k], v);
  set("drink", one ? { id: one.drink_id, name: one.name } : null);
  set("location", visit.location);
  set("date", visit.timestamp ? new Date(visit.timestamp) : new Date());
  set("users", visit.attendees || []);
  set("visit_drinks", (visit.drinks ?? []).map((d: any) => ({ id: d.id, drink: { id: d.drink_id, name: d.name }, date: d.timestamp, to_go: d.to_go })));
  set("editing", visit.id);
}
/** The visit whose picks are in the form, if any. */
export const useEditing = () => useQuery<string | null>({ queryKey: ["selected", "editing"], queryFn: () => null, enabled: false }).data ?? null;

export function resetSelection(queryClient: ReturnType<typeof useQueryClient>) {
  for (const k of ["location", "date", "drink", "editing"]) queryClient.setQueryData(["selected", k], null);
  queryClient.setQueryData(["selected", "users"], []);
  queryClient.setQueryData(["selected", "visit_drinks"], []);
}
