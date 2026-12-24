import { router, useIsFocused, useSegments } from "expo-router";
import { LayoutGrid } from "lucide-react-native";
import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { BackHandler, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useOpenedBy, usePageOpener } from "@/features/shell/page-opener";
import { PlaneTabs, useKeyboardVisible, type PlaneTab } from "@/features/shell/plane-tabs";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { TabGroup } from "@/shared/ui";
import { House, CalendarDays, Map, Wallet } from "@/shared/ui/brand-lucide";

export type TripSection = "overview" | "itinerary" | "places" | "fund" | "tools";
const routes = {
  overview: "/trip/[id]",
  itinerary: "/trip/[id]/itinerary",
  places: "/trip/[id]/places",
  fund: "/trip/[id]/fund",
  tools: "/trip/[id]/tools",
} as const;

const SECTIONS: (PlaneTab & { key: TripSection })[] = [
  { key: "overview", label: "Tổng quan", icon: House, idle: House },
  { key: "itinerary", label: "Lịch trình", icon: CalendarDays, idle: CalendarDays },
  { key: "places", label: "Bản đồ", icon: Map, idle: Map },
  { key: "fund", label: "Quỹ", icon: Wallet, idle: Wallet },
  { key: "tools", label: "Tiện ích", icon: LayoutGrid, idle: LayoutGrid },
];

/** Place of a section in the bar, for `useTabArrival`. */
export const sectionOrder = (section: TripSection) => SECTIONS.findIndex((item) => item.key === section);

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

/** Lets the section on screen show or hide the bar of its trip. */
const TripBarContext = createContext<(shown: boolean) => void>(() => {});

/**
 * A section screen tells the trip bar whether to show. The bar itself lives once in the trip
 * layout, above the screens, so it stays still and the plane can fly from section to section.
 * `null` keeps it as it is, for a section that is still loading.
 */
export function TripTabBar({ visible = true }: { visible?: boolean | null }) {
  const setShown = useContext(TripBarContext);
  const focused = useIsFocused();
  useEffect(() => {
    if (focused && visible !== null) setShown(visible);
  }, [focused, setShown, visible]);
  return null;
}

const LeaveTripContext = createContext<() => void>(() => {});

/** Goes back to the list of trips, through the clouds when that is how the trip was opened. */
export const useLeaveTrip = () => useContext(LeaveTripContext);

/** Hosts the trip screens with the floating pill of the workspace (web-new TripMobileNav): five sections. */
export function TripBarHost({ id, children }: PropsWithChildren<{ id: string }>) {
  const segments: string[] = useSegments();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const { reduceMotion } = useAccessibilityPreferences();
  const [shown, setShown] = useState(false);
  const leaf = segments[0] === "trip" ? segments[segments.indexOf("[id]") + 1] ?? "overview" : undefined;
  const index = SECTIONS.findIndex((section) => section.key === leaf);
  const viaClouds = useOpenedBy("clouds");
  const { close } = usePageOpener();
  const leave = useCallback(() => {
    const go = () => router.dismissTo("/(tabs)/trips");
    if (viaClouds) close("clouds", go);
    else go();
  }, [close, viaClouds]);
  const atStart = viaClouds && leaf === "overview";
  useEffect(() => {
    if (!atStart) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => back.remove();
  }, [atStart, leave]);
  return (
    <LeaveTripContext.Provider value={leave}>
      <TripBarContext.Provider value={setShown}>
        <View className="flex-1 bg-background">
          <TabGroup reduceMotion={reduceMotion} riseFirst={viaClouds}>{children}</TabGroup>
          {shown && index >= 0 && !keyboard && (
            <Animated.View
              entering={reduceMotion ? undefined : FadeIn.duration(140)}
              exiting={reduceMotion ? undefined : FadeOut.duration(140)}
              pointerEvents="box-none"
              style={{ position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 6, flexDirection: "row" }}
            >
              <PlaneTabs
                tabs={SECTIONS}
                index={index}
                labelSize="text-[10.5px]"
                onSelect={(to) => switchTripSection(id, SECTIONS[index].key, SECTIONS[to].key)}
              />
            </Animated.View>
          )}
        </View>
      </TripBarContext.Provider>
    </LeaveTripContext.Provider>
  );
}
