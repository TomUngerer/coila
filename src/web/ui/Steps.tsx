import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFriendGroupsByUser } from "@/api/groups";
import { useUserVisitCurrent } from "@/api/visits";
import { useUsuals } from "@/api/visits/usuals";
import { useAuth } from "@/providers/AuthProvider";
import { router } from "../router";
import { DrinkArt, PeopleArt, PinArt } from "./StepArt";
import { haptic } from "./haptics";
import { useCircle } from "./circle";
import { t } from "./i18n";

/** Circle sizes: the current step, its neighbour, the one after. */
const SIZE = [100, 70, 60];
/** The step shown last, so the circles grow and shrink from there: each step is its own screen. */
let last: number | null = null;

/**
 * The check-in's three steps, the current one large and dark, the others grey. Once you're checked in you can jump between them;
 * before that the place comes first. `onConfirm`: something on this screen isn't saved yet, so a tap on another circle
 * saves it, as the button does, then goes to that step.
 * `friends`: how many are picked on this screen, not saved yet.
 */
export default function Steps({ at, friends, onConfirm }: { at: 0 | 1 | 2; friends?: number; onConfirm?: (href: string) => void }) {
  const { userId } = useAuth();
  const { data: visit } = useUserVisitCurrent(userId);
  useFriendGroupsByUser(userId); // asked for from the first step, so the People step opens complete
  useUsuals(); // and the coffee step
  const queryClient = useQueryClient();
  const circle = useCircle<HTMLButtonElement>("step");
  const [big, setBig] = useState(last ?? at);
  const [moved] = useState(last !== null && last !== at); // from another step: the pin grows from its small self, not from nothing
  useEffect(() => {
    last = at;
    const id = requestAnimationFrame(() => setBig(at));
    return () => cancelAnimationFrame(id);
  }, [at]);
  // Left for good: the next check-in opens on its own first step.
  useEffect(() => () => { setTimeout(() => { if (!document.querySelector(".steps")) last = null; }, 400); }, []);

  const steps: { href: string; label: string; art: ReactNode; done: boolean; prepare?: () => void }[] = [
    { href: "/check-in/place", label: t("Place"), art: <PinArt />, done: !!visit, prepare: () => queryClient.setQueryData(["selected", "location"], visit?.location ?? null) },
    { href: "/check-in/people", label: t("People"), art: <PeopleArt friends={(friends ?? visit?.attendees?.length ?? 0) > 0} />, done: !!visit?.attendees?.length, prepare: () => queryClient.setQueryData(["selected", "users"], visit?.attendees ?? []) },
    { href: "/check-in/drink", label: t("Coffees"), art: <DrinkArt full={big === 2} />, done: !!visit?.drinks?.length },
  ];
  return (
    <nav aria-label={t("Check-in steps")}>
      <ol className="steps" data-pin={at === 0 || undefined} data-moved={moved || undefined}>
        {steps.map((s, i) => {
          const size = SIZE[Math.abs(i - big)];
          return (
            <li key={s.href}>
              <button ref={i === at ? circle : undefined} type="button" className="steps-item" aria-label={s.done ? `${s.label}, ${t("done")}` : s.label} aria-current={i === at ? "step" : undefined}
                data-on={i === big || undefined} disabled={i !== at && !visit && !(onConfirm && i === at + 1)} style={{ width: size, height: size }}
                onClick={() => { if (i === at) return; haptic(); if (onConfirm) return onConfirm(s.href); s.prepare?.(); router.replace(s.href as any); }}>
                <span className="steps-art" style={{ transform: `scale(${size / 100})` }}>{s.art}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
