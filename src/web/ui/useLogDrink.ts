import { useQueryClient } from "@tanstack/react-query";
import { useDeleteVisitDrink, useDeleteVisitDrinks, useInsertUserVisitDrink, useRestoreVisitDrinks, type UserVisitDrink } from "@/api/visit_drinks";
import { useRate } from "@/api/tastes";
import { useAuth } from "@/providers/AuthProvider";
import { haptic } from "./haptics";
import { t } from "./i18n";
import { sayKeptBean } from "./beans";
import { toast } from "./toast";
import { friendlyError } from "./errors";
import { dequeue, enqueue, isOfflineError, waitsAlready } from "./pendingDrinks";

const REPEAT_MS = 60_000;

/** Take back a drink that was just logged. */
export function useUndoDrink() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const remove = useDeleteVisitDrink();
  // A promise, not mutate's callbacks: those are dropped once the screen that logged the drink is gone.
  return async (id: string) => {
    try {
      await remove.mutateAsync(id as any);
      queryClient.invalidateQueries({ queryKey: ["user_visits", userId] });
      toast(t("Coffee removed"), "success");
    } catch {
      toast(t("Couldn't remove it."), "error");
    }
  };
}

/** Remove a visit's drinks (one, or a group of the same), with a message that can put them back. Answers false when they're still there. */
export function useRemoveDrinks() {
  const remove = useDeleteVisitDrinks();
  const restore = useRestoreVisitDrinks();
  return async (visitId: string, drinks: UserVisitDrink[]) => {
    if (remove.isPending) return false;
    const several = drinks.length > 1;
    const putBack = async () => {
      try {
        await restore.mutateAsync({ visitId, drinks });
      } catch (e) {
        toast(friendlyError(e as Error, t(several ? "Couldn't restore them. Try again." : "Couldn't restore it. Try again.")), "error");
      }
    };
    try {
      await remove.mutateAsync({ visitId, drinks });
      toast(drinks[0].name ?? t("Your coffee"), "success", { label: several ? t("%{n} coffees removed", { n: drinks.length }) : t("Coffee removed"), ms: several ? 8000 : 6000, action: { label: t("Undo"), run: putBack } });
      return true;
    } catch (e) {
      toast(friendlyError(e as Error, t(several ? "Couldn't remove them. Try again." : "Couldn't remove it.")), "error");
      return false;
    }
  };
}

/**
 * Log a drink into the current visit, then confirm it with a toast that can
 * undo it. If the same drink was already logged in the last minute (a double
 * tap, usually), the toast says so, so it's easy to take back.
 */
export function useLogDrink() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const insert = useInsertUserVisitDrink();
  const undo = useUndoDrink();
  const rate = useRate();

  const log = (
    visit: { id: string; location?: { id: any }; drinks?: any[] },
    drink: { id: any; name?: string; to_go?: boolean },
    opts: { label?: string; onLogged?: () => void } = {},
  ) => {
    const now = Date.now();
    const repeat = waitsAlready(Number(drink.id), now, REPEAT_MS) || (visit.drinks ?? []).some(
      (d: any) => String(d.drink_id) === String(drink.id) && now - new Date(d.timestamp).getTime() < REPEAT_MS,
    );
    // No signal: keep it on the phone with its real time, and send it when the connection is back.
    const queue = () => {
      const key = enqueue({ user_visit_id: visit.id, drink_id: Number(drink.id), timestamp: new Date(now).toISOString(), to_go: drink.to_go, name: drink.name, userId: userId ?? undefined });
      setTimeout(() => haptic(repeat ? "thud" : "tick"), 120);
      toast(drink.name ?? t("Your coffee"), "drink", {
        label: t(repeat ? "Again within a minute. Saved on your phone: it'll be sent when you're back online" : "Saved on your phone: it'll be sent when you're back online"), ms: 7000,
        action: { label: t("Undo"), run: () => (dequeue(key) ? toast(t("Coffee removed"), "success") : toast(t("It's already been sent. Remove it from the Calendar."), "error")) },
      });
      sayKeptBean(visit.id);
      opts.onLogged?.();
    };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return queue();
    insert.mutate(
      { drink: { user_visit_id: visit.id, drink_id: drink.id, to_go: drink.to_go }, location_id: visit.location?.id },
      {
        onSuccess(res) {
          queryClient.invalidateQueries({ queryKey: ["user_visits", userId] });
          setTimeout(() => haptic(repeat ? "thud" : "tick"), 120);
          toast(drink.name ?? t("Your coffee"), "drink", {
            label: repeat ? t("Again within a minute") : opts.label ?? t(drink.to_go ? "Logged, to go" : "Logged"),
            ms: repeat ? 7000 : res?.rate ? 8000 : 5000,
            // Asked once for each coffee at each café.
            rate: res?.rate && !repeat ? (liked) => {
              haptic("tick");
              rate.mutateAsync({ drink: Number(drink.id), place: Number(visit.location?.id), liked }).catch((e) => toast(friendlyError(e as Error, t("Couldn't save. Try again.")), "error"));
            } : undefined,
            action: res?.id
              ? {
                  label: t("Undo"),
                  run: () => undo(res.id),
                  undoDrink: res.id,
                }
              : undefined,
          });
          sayKeptBean(visit.id);
          opts.onLogged?.();
        },
        onError(e: any) {
          if (isOfflineError(e)) return queue();
          haptic("thud");
          toast(friendlyError(e, t("Couldn't log that coffee. Try again.")), "error");
        },
      },
    );
  };

  return { log, isPending: insert.isPending };
}
