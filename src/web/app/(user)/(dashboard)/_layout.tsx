import { router, Stack, useCleanPath } from "../../../router";
import { t } from "../../../ui/i18n";
import { rollAway } from "../../../ui/circle";
import { Wordmark } from "../../../ui/Logo";

const STEPS = ["/check-in/place", "/check-in/people", "/check-in/drink", "/invite-out"];

/**
 * The check-in steps: on the page colour, a back arrow and the COILÀ word, as on Today. Back leaves the check-in
 * (the circles move between steps, and take each other's place in the history). Inviting mates, and the "new type" forms, go back as usual.
 */
export default function DashboardLayout() {
  const path = useCleanPath(), step = STEPS.includes(path);
  const headerLeft = step
    ? () => <button type="button" className="icon-btn" aria-label={t("Back")} onClick={() => rollAway(path === "/invite-out" ? router.back : router.home, true)}><i className="fa-solid fa-arrow-left" aria-hidden="true" /></button>
    : undefined;
  return <Stack screenOptions={{ title: "", headerLeft, headerTitle: () => <Wordmark height={26} />, headerTitleAlign: "center", headerShadowVisible: false, headerStyle: { backgroundColor: "var(--bg)" } }} />;
}
