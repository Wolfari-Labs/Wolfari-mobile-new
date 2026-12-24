import { Tabs } from "expo-router";
import type { ComponentProps } from "react";

import { AuthGate } from "@/features/auth/session/auth-gate";
import { FloatingTabBar } from "@/features/shell/tab-bar";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { TabGroup } from "@/shared/ui";

type ScreenOptions = Exclude<ComponentProps<typeof Tabs>["screenOptions"], ((...args: never[]) => unknown) | undefined>;

/** The old page fades while drifting away from the new one, whose blocks then fly in (`FlyIn`). */
const makeWay: ScreenOptions["sceneStyleInterpolator"] = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-48, 0, 48] }) }],
  },
});

export default function TabsLayout() {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  return (
    <AuthGate>
      <TabGroup reduceMotion={reduceMotion}>
        <Tabs
          tabBar={(props) => <FloatingTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            animation: reduceMotion ? "none" : "fade",
            sceneStyleInterpolator: reduceMotion ? undefined : makeWay,
            sceneStyle: { backgroundColor: colors.background },
          }}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="trips" />
          <Tabs.Screen name="notifications" />
          <Tabs.Screen name="profile" />
        </Tabs>
      </TabGroup>
    </AuthGate>
  );
}
