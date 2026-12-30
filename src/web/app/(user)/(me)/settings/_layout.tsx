import { Stack } from "../../../../router";

export default function SettingsLayout() {
  return (
    <Stack screenOptions={{ headerTitleAlign: "center", headerStyle: { backgroundColor: "var(--bg)" }, headerShadowVisible: false }}>
      <Stack.Screen name="index" options={{ title: "Settings" }} />
      <Stack.Screen name="profile" options={{ title: "My profile" }} />
      <Stack.Screen name="account" options={{ title: "My account" }} />
      <Stack.Screen name="password" options={{ title: "Change password" }} />
      <Stack.Screen name="preferences" options={{ title: "Preferences" }} />
      <Stack.Screen name="review" options={{ title: "To review" }} />
      <Stack.Screen name="stopped" options={{ title: "Stopped edits" }} />
      <Stack.Screen name="editors" options={{ title: "Coilà beans" }} />
      <Stack.Screen name="privacy-policy" options={{ title: "Privacy policy" }} />
      <Stack.Screen name="terms-and-conditions" options={{ title: "Terms and conditions" }} />
    </Stack>
  );
}
