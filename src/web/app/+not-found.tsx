import { useAuth } from "@/providers/AuthProvider";
import { ChildContext } from "../routing";
import RootLayout from "./_layout";
import UserLayout from "./(user)/_layout";
import { Empty } from "../ui/State";
import { ButtonLink } from "../ui/Button";
import { t } from "../ui/i18n";

const Lost = () => <div className="page"><Empty title={t("This page doesn't exist")} action={<ButtonLink href="/">{t("Back to Today")}</ButtonLink>}>{t("The link may be old, or the address mistyped.")}</Empty></div>;
const here = { name: "404", base: "/", render: () => <Lost /> };

/** Signed in, the menu stays, to go anywhere from. */
function InApp() {
  const { userId } = useAuth();
  return userId ? <ChildContext.Provider value={here}><UserLayout /></ChildContext.Provider> : <Lost />;
}
const root = { name: "404", base: "/", render: () => <InApp /> };

/** No route leads here, so it brings its own layouts: the session first. */
export default function NotFound() {
  return <ChildContext.Provider value={root}><RootLayout /></ChildContext.Provider>;
}
