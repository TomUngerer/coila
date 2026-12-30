import { Fragment, useEffect, type ReactNode } from "react";
import QueryProvider from "@/providers/QueryProvider";
import AuthProvider from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Slot } from "../router";
import { setLang } from "../ui/i18n";
import { feelTaps } from "../ui/haptics";

/** Keeps t() (ui/i18n) on the user's language; the routes re-render when it changes. */
function LanguageSync({ children }: { children: ReactNode }) {
  const { language, isMarseillais } = useStrings();
  setLang(language, isMarseillais);
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
    document.documentElement.toggleAttribute("data-mrs", isMarseillais); // blue instead of orange (app.css)
  }
  try { localStorage.setItem("coila-lang", language); localStorage.setItem("coila-mrs", isMarseillais ? "1" : ""); } catch { /* blocked storage */ }
  return <Fragment key={`${language}${isMarseillais}`}>{children}</Fragment>;
}

/** Every screen: data cache and session around the routes. */
export default function RootLayout() {
  useEffect(feelTaps, []);
  return (
    <QueryProvider>
      <AuthProvider>
        <LanguageSync>
          <Slot />
        </LanguageSync>
      </AuthProvider>
    </QueryProvider>
  );
}
