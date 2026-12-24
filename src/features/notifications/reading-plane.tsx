import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { PLANE_PATH } from "@/features/shell/plane-path";
import { useTheme } from "@/shared/theme/theme-provider";
import { END, flightMs, readerPose, readerTrail, type Route } from "./read-all-flight";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const SIZE = 55;

/** Flies over the rows on screen and reports how many it has passed. */
export function ReadingPlane({ route, rows, onPass, onDone }: {
  route: Route;
  /** Middle of each row, from the top down. */
  rows: number[];
  onPass: (count: number) => void;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const clock = useSharedValue(0);
  const latest = useRef({ onPass, onDone });
  useEffect(() => {
    latest.current = { onPass, onDone };
  });
  useEffect(() => {
    const done = () => latest.current.onDone();
    clock.set(
      withTiming(END, { duration: flightMs(rows.length), easing: Easing.linear, reduceMotion: ReduceMotion.Never }, () => {
        "worklet";
        scheduleOnRN(done);
      }),
    );
  }, [clock, rows.length]);
  const passed = (count: number) => latest.current.onPass(count);
  useAnimatedReaction(
    () => {
      const { y } = readerPose(route, Math.min(1, clock.get()));
      return rows.filter((middle) => middle < y).length;
    },
    (count, before) => {
      if (count && count !== before) scheduleOnRN(passed, count);
    },
  );
  const plane = useAnimatedStyle(() => {
    const { x, y, angle, flip } = readerPose(route, clock.get());
    return { transform: [{ translateX: x - SIZE / 2 }, { translateY: y - SIZE / 2 }, { rotate: `${angle}deg` }, { scaleY: flip }] };
  });
  const trail = useAnimatedProps(() => ({ d: readerTrail(route, clock.get()) }));
  const fade = useAnimatedStyle(() => ({ opacity: readerPose(route, clock.get()).trailOpacity }));
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Animated.View style={[StyleSheet.absoluteFill, fade]}>
        <Svg width="100%" height="100%">
          <AnimatedPath animatedProps={trail} fill="none" stroke="#f7b52c" strokeWidth={4} strokeLinecap="round" strokeDasharray="1 11" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: SIZE, height: SIZE }, plane]}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 48 48">
          <Path d={PLANE_PATH} fill={colors.primary} />
        </Svg>
      </Animated.View>
    </View>
  );
}
