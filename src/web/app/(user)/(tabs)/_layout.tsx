import { Tabs } from "../../../router";
import { IconButton } from "../../../ui/Button";
import Icon from "../../../ui/Icon";
import { t } from "../../../ui/i18n";

/** The tab screens' headers. (The menu itself is drawn by the signed-in shell.) */
export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerTitleAlign: "center" }}>
      <Tabs.Screen name="index" />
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
