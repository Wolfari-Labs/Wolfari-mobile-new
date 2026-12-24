import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedProps, useAnimatedStyle, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { shadowPop } from "@/shared/theme/tokens";
import { cn } from "@/shared/ui/cn";
import { FLIGHT_HEADROOM } from "./model/tab-flight";
import { PLANE_PATH } from "./plane-path";
import { useTabFlight } from "./use-tab-flight";

/** `icon` shows on the selected tab, `idle` on the others. */
export type PlaneTab = { key: string; label: string; icon: LucideIcon; idle: LucideIcon };

/** True while the on-screen keyboard is up, when a floating bar would cover the field. */
export function useKeyboardVisible() {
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

const PLANE_SIZE = 38;
const TRAIL = "#f7b52c";
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** One tab: the pill and the colour icon open when the plane lands on it. */
function TabCell({ index, open, reduceMotion, focused, tab, labelSize, onPress }: {
  index: number;
  open: SharedValue<number>;
  reduceMotion: boolean;
  focused: boolean;
  tab: PlaneTab;
  labelSize: string;
  onPress: (event: GestureResponderEvent) => void;
}) {
  const { colors } = useTheme();
  const { icon: Colour, idle: Line } = tab;
  const duration = reduceMotion ? 0 : 200;
  const pill = useAnimatedStyle(() => {
    const on = open.get() === index;
    return { opacity: withTiming(on ? 1 : 0, { duration }), transform: [{ scale: withTiming(on ? 1 : 0.4, { duration }) }] };
  });
  const colour = useAnimatedStyle(() => {
    const on = open.get() === index;
    return { opacity: withTiming(on ? 1 : 0, { duration }), transform: [{ scale: withTiming(on ? 1 : 0.8, { duration }) }] };
  });
  const line = useAnimatedStyle(() => ({ opacity: withTiming(open.get() === index ? 0 : 1, { duration }) }));
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: focused }}
      aria-selected={focused}
      onPress={onPress}
      className="h-[54px] flex-1 items-center justify-center gap-[3px]"
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 27, backgroundColor: colors.primarySoft }, pill]} />
      <View pointerEvents="none" style={styles.icon}>
        <Animated.View style={[styles.glyph, line]}>
          <Line size={21} color={colors.mutedForeground} strokeWidth={2} />
        </Animated.View>
        <Animated.View style={[styles.glyph, colour]}>
          <Colour size={24} color={colors.primarySoftForeground} strokeWidth={2} />
        </Animated.View>
      </View>
      <Text numberOfLines={1} className={cn("font-sans-bold", labelSize, focused ? "text-primary-soft-foreground" : "text-muted-foreground")}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

/** The plane and its trail, drawn over the bar and the space above it. */
function FlightLayer({ pose, color }: { pose: ReturnType<typeof useTabFlight>["pose"]; color: string }) {
  const plane = useAnimatedStyle(() => {
    const { x, y, angle, flip, air } = pose.get();
    return {
      opacity: withTiming(air ? 1 : 0, { duration: air ? 0 : 140 }),
      transform: [
        { translateX: x - PLANE_SIZE / 2 },
        { translateY: y + FLIGHT_HEADROOM - PLANE_SIZE / 2 },
        { rotate: `${angle}deg` },
        { scaleY: flip },
      ],
    };
  });
  const fade = useAnimatedStyle(() => ({ opacity: withTiming(pose.get().air ? 1 : 0, { duration: pose.get().air ? 0 : 350 }) }));
  const trail = useAnimatedProps(() => ({ d: pose.get().trail }));
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.flight}>
      <Animated.View style={[StyleSheet.absoluteFill, fade]}>
        <Svg width="100%" height="100%">
          <AnimatedPath animatedProps={trail} fill="none" stroke={TRAIL} strokeWidth={4} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.plane, plane]}>
        <Svg width={PLANE_SIZE} height={PLANE_SIZE} viewBox="0 0 48 48">
          <Path d={PLANE_PATH} fill={color} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** The white pill of tabs whose selection is carried by the plane. Fills the width it is given. */
export function PlaneTabs({ tabs, index, labelSize = "text-[11px]", onSelect }: {
  tabs: PlaneTab[];
  index: number;
  labelSize?: string;
  onSelect: (index: number) => void;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const { pose, open, gesture, flyTo, isDragClick, onWidth } = useTabFlight({ index, count: tabs.length, reduceMotion, onSelect });
  return (
    <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
      <View collapsable={false} className="flex-1" onLayout={(event) => onWidth(event.nativeEvent.layout.width)}>
        <View accessibilityRole="tablist" style={shadowPop} className="flex-row rounded-full border border-border bg-surface p-[5px]">
          {tabs.map((tab, position) => (
            <TabCell
              key={tab.key}
              index={position}
              open={open}
              reduceMotion={reduceMotion}
              focused={position === index}
              tab={tab}
              labelSize={labelSize}
              onPress={(event) => {
                // A key press hands over the bare DOM event, without `nativeEvent`.
                if (isDragClick(event.timeStamp)) return;
                flyTo(position);
                onSelect(position);
              }}
            />
          ))}
        </View>
        {reduceMotion ? null : <FlightLayer pose={pose} color={colors.primary} />}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  icon: { width: 24, height: 24 },
  glyph: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  flight: { position: "absolute", left: 0, right: 0, top: -FLIGHT_HEADROOM, bottom: 0 },
  plane: { position: "absolute", left: 0, top: 0, width: PLANE_SIZE, height: PLANE_SIZE },
});
