import { useUnreadCount } from "@/api/notifications";
import { Link, Tabs } from "../../../router";
import { IconButton } from "../../../ui/Button";
import Icon from "../../../ui/Icon";
import { t } from "../../../ui/i18n";
import { Wordmark } from "../../../ui/Logo";

/** The bell, top right on Today, with a dot while something's unread. */
function Bell() {
  const unread = useUnreadCount();
  return (
    <Link href="/notifications" className="icon-btn bell" aria-label={unread ? t("Notifications, %{n} unread", { n: unread }) : t("Notifications")}>
      <Icon name="bell" />
      {unread ? <span className="bell-dot" aria-hidden="true" /> : null}
    </Link>
  );
}

/** The tab screens' headers. (The menu itself is drawn by the signed-in shell.) */
export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerTitleAlign: "center" }}>
      {/* Here rather than in Today: until its code is in, the bar would be an empty white one. */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Coilà",
          headerTitle: () => <h1><Wordmark height={26} /></h1>,
          headerStyle: { backgroundColor: "var(--bg)" },
          headerShadowVisible: false,
          headerLeft: () => <Link href="/settings" className="icon-btn" aria-label={t("Settings")}><Icon name="gear" /></Link>,
          headerRight: () => <Bell />,
        }}
      />
      <Tabs.Screen name="explore" options={{ headerShown: false, title: "Explore" }} />
      <Tabs.Screen name="calendar" options={{ headerShown: false, title: "Calendar" }} />
      <Tabs.Screen
        name="crawls"
        options={{
          title: t("Coffee crawls"),
          headerLeft: () => <IconButton href="/crawls/new" label={t("New coffee crawl")} icon={<Icon name="plus" />} />,
          headerRight: () => <IconButton href="/explore" label={t("Search")} icon={<Icon name="magnifying-glass" />} />,
        }}
      />
      <Tabs.Screen
        name="me"
        options={{
          // No bar: the page has its own header, with Settings and your buddies on it.
          headerShown: false,
          title: "Me",
        }}
      />
    </Tabs>
  );
}
