import { Wordmark } from "./Logo";
import { t } from "./i18n";

/** While the session loads: the logo's cup, and its word with a wave of light across it (public/logo.svg has the word in it already). */
export default function Splash() {
  return (
    <div className="splash" role="status" aria-label={t("Loading")}>
      <img src="/assets/images/logo-cup.svg" alt="" width={112} height={108} className="logo" />
      <span className="splash-word" aria-hidden="true"><Wordmark height={44} /></span>
    </div>
  );
}
