import { Stack } from "../../../router";

export default function CrawlsLayout() {
  return (
    <Stack screenOptions={{ headerTitleAlign: "center", headerStyle: { backgroundColor: "var(--bg)" }, headerShadowVisible: false }}>
      <Stack.Screen name="new" options={{ title: "New coffee crawl" }} />
      <Stack.Screen name="[id]/edit" options={{ title: "Edit coffee crawl" }} />
      <Stack.Screen name="featured" options={{ title: "Featured crawls" }} />
      <Stack.Screen name="created" options={{ title: "Your crawls" }} />
      <Stack.Screen name="saved" options={{ title: "Saved crawls" }} />
      <Stack.Screen name="all" options={{ title: "All coffee crawls" }} />
    </Stack>
  );
}
