import { Link, Screen } from "../../router";
import { Empty } from "../../ui/State";
import { t } from "../../ui/i18n";

export default function NotFound() {
  return (
    <>
      <Screen options={{ headerShown: false, title: "Page not found" }} />
      <div className="page"><Empty page title={t("This page doesn't exist.")} action={<Link href="/" className="btn">{t("Back to Today")}</Link>} /></div>
    </>
  );
}
