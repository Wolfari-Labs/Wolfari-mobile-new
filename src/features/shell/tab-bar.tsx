import { router, type Tabs } from "expo-router";
import { Bell, House, Map, Plus, UserRound, type LucideIcon } from "lucide-react-native";
import { useEffect, useState, type ComponentProps } from "react";
import { Keyboard, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/shared/theme/theme-provider";
import { shadowPop } from "@/shared/theme/tokens";
import { cn } from "@/shared/ui/cn";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: "Trang chủ", icon: House },
  trips: { label: "Chuyến đi", icon: Map },
  notifications: { label: "Thông báo", icon: Bell },
  profile: { label: "Tài khoản", icon: UserRound },
};

/** Room a tab screen keeps at the bottom so its last item clears the floating bar. */
export const TAB_BAR_SPACE = 92;

function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setVisible(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/** Floating pill with the four tabs, plus the round "create trip" button beside it (web-new mobile nav). */
export function FloatingTabBar({ state, navigateToTab }: TabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  if (keyboard) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 6 }}
      className="flex-row items-center gap-2.5"
    >
      <View accessibilityRole="tablist" style={shadowPop} className="flex-1 flex-row rounded-full border border-border bg-surface p-[5px]">
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          const Glyph = tab.icon;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: focused }}
              onPress={() => navigateToTab(route.key)}
              className={cn("h-[54px] flex-1 items-center justify-center gap-[3px] rounded-full", focused && "bg-primary-soft")}
            >
              <Glyph size={21} color={focused ? colors.primarySoftForeground : colors.mutedForeground} strokeWidth={2} />
              <Text numberOfLines={1} className={cn("font-sans-bold text-[11px]", focused ? "text-primary-soft-foreground" : "text-muted-foreground")}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tạo chuyến đi"
        onPress={() => router.push("/create-trip")}
        style={{ shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}
        className="h-[62px] w-[62px] items-center justify-center rounded-full bg-primary active:opacity-85"
      >
        <Plus size={28} color={colors.primaryForeground} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}
