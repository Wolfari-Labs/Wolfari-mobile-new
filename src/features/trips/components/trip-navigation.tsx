import { router } from "expo-router";
import { House, CalendarDays, LayoutGrid, Map, Wallet, type LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/shared/theme/theme-provider";
import { shadowPop } from "@/shared/theme/tokens";
import { cn } from "@/shared/ui/cn";

export type TripSection = "overview" | "itinerary" | "places" | "fund" | "tools";
const routes = {
  overview: "/trip/[id]",
  itinerary: "/trip/[id]/itinerary",
  places: "/trip/[id]/places",
  fund: "/trip/[id]/fund",
  tools: "/trip/[id]/tools",
} as const;

const SECTIONS: { value: TripSection; label: string; icon: LucideIcon }[] = [
  { value: "overview", label: "Tổng quan", icon: House },
  { value: "itinerary", label: "Lịch trình", icon: CalendarDays },
  { value: "places", label: "Bản đồ", icon: Map },
  { value: "fund", label: "Quỹ", icon: Wallet },
  { value: "tools", label: "Tiện ích", icon: LayoutGrid },
];

/** Room a trip section keeps at the bottom so its last item clears the floating trip bar. */
export const TRIP_BAR_SPACE = 92;

/** Opens a trip section from outside the trip (a card, a notification): a normal push. */
export function openTripSection(id: string, section: TripSection = "overview") {
  router.push({ pathname: routes[section], params: { id } });
}

/**
 * Sections are siblings, not a drill-down: switching replaces the current section and Overview
 * pops back to the existing overview, so the back stack stays [list → overview → one section].
 */
export function switchTripSection(id: string, from: TripSection, to: TripSection) {
  if (from === to) return;
  if (to === "overview") router.dismissTo({ pathname: routes.overview, params: { id } });
  else if (from === "overview") router.push({ pathname: routes[to], params: { id } });
  else router.replace({ pathname: routes[to], params: { id } });
}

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

/** The floating pill of the trip workspace (web-new TripMobileNav): five sections. */
export function TripTabBar({ id, active }: { id: string; active: TripSection }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  if (keyboard) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={[shadowPop, { position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 6 }]}
      className="flex-row rounded-full border border-border bg-surface p-[5px]"
    >
      {SECTIONS.map(({ value, label, icon: Glyph }) => {
        const on = value === active;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPress={() => switchTripSection(id, active, value)}
            className={cn("h-[54px] flex-1 items-center justify-center gap-[3px] rounded-full", on && "bg-primary-soft")}
          >
            <Glyph size={20} color={on ? colors.primarySoftForeground : colors.mutedForeground} />
            <Text numberOfLines={1} className={cn("font-sans-bold text-[10.5px]", on ? "text-primary-soft-foreground" : "text-muted-foreground")}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
