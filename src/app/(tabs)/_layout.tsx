import { Tabs } from "expo-router";

import { AuthGate } from "@/features/auth/session/auth-gate";
import { FloatingTabBar } from "@/features/shell/tab-bar";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";

export default function TabsLayout() {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  return (
    <AuthGate>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: reduceMotion ? "none" : "fade",
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="trips" />
        <Tabs.Screen name="notifications" />
        <Tabs.Screen name="profile" />
      </Tabs>
    </AuthGate>
  );
}
