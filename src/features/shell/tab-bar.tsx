import { router, type Tabs } from "expo-router";
import { Bell as BellLine, Briefcase, House as HouseLine, Plus, UserRound as UserLine } from "lucide-react-native";
import { useRef, type ComponentProps, type ComponentRef } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/shared/theme/theme-provider";
import { ThemeReveal } from "@/shared/theme/theme-reveal";
import { Bell, House, Trips, UserRound } from "@/shared/ui/brand-lucide";
import { Press } from "@/shared/ui/press";
import { usePageOpener } from "./page-opener";
import { PlaneTabs, useKeyboardVisible, type PlaneTab } from "./plane-tabs";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

/** Selected tabs show the full-colour brand icon; the others a quiet stroke version. */
const TABS: Record<string, Omit<PlaneTab, "key">> = {
  index: { label: "Trang chủ", icon: House, idle: HouseLine },
  trips: { label: "Chuyến đi", icon: Trips, idle: Briefcase },
  notifications: { label: "Thông báo", icon: Bell, idle: BellLine },
  profile: { label: "Tài khoản", icon: UserRound, idle: UserLine },
};

/** Room a tab screen keeps at the bottom so its last item clears the floating bar. */
export const TAB_BAR_SPACE = 92;

/** Floating pill with the four tabs, plus the round "create trip" button beside it (web-new mobile nav). */
export function FloatingTabBar(props: TabBarProps) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  if (keyboard) return null;
  return (
    <ThemeReveal pointerEvents="box-none" style={{ position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 6 }}>
      <Bar {...props} />
    </ThemeReveal>
  );
}

function Bar({ state, navigateToTab }: TabBarProps) {
  const { colors } = useTheme();
  const { openFromPlus } = usePageOpener();
  const plus = useRef<ComponentRef<typeof View>>(null);
  const tabs = state.routes.filter((route) => TABS[route.name]).map((route) => ({ key: route.key, ...TABS[route.name] }));
  const selected = Math.max(0, tabs.findIndex((tab) => tab.key === state.routes[state.index]?.key));
  return (
    <View pointerEvents="box-none" className="flex-row items-center gap-2.5">
      <PlaneTabs tabs={tabs} index={selected} onSelect={(index) => navigateToTab(tabs[index].key)} />
      <Press
        accessibilityRole="button"
        accessibilityLabel="Tạo chuyến đi"
        ref={plus}
        onPress={() =>
          plus.current?.measureInWindow((x, y, width, height) => openFromPlus({ x: x + width / 2, y: y + height / 2 }, () => router.push("/create-trip")))
        }
        faceStyle={{ shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}
        face="h-[62px] w-[62px] items-center justify-center rounded-full bg-primary"
      >
        <Plus size={28} color={colors.primaryForeground} strokeWidth={2.6} />
      </Press>
    </View>
  );
}
