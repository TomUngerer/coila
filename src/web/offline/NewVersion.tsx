import { inFlow } from "../carry";
import { useCleanPath } from "../router";
import { t } from "../ui/i18n";
import { useNewVersion } from "./version";

/** One line above the page when a new version of Coilà is ready. Not in the middle of a form or a check-in: it can wait. */
export default function NewVersion() {
  const ready = useNewVersion();
  useCleanPath(); // drawn again on every screen
  return (
    <div role="status">
      {ready && !inFlow() ? (
        <p className="offline-bar new-version">
          {t("New version")}
          <button type="button" onClick={() => location.reload()}>{t("Refresh")}</button>
        </p>
      ) : null}
    </div>
  );
}
