import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { usePageGestures } from "@/features/shell/pull-flight";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { radii } from "@/shared/theme/tokens";
import { BAND, dragPos, PAGE_SPRING, pagePose, settlePage } from "./flip";

const RINGS = 5;

/**
 * A pad of month pages. Drag up to turn the page over its top edge and show the next month, down
 * to bring the previous one back; `index` changes once the page has come to rest. `page` draws
 * one month; its `band` clock runs from 0 (seconds) once that page lies on top.
 */
export function FlipPad({ index, height, onIndex, onHold, draggingRef, page, turnTo }: {
  index: number;
  height: number;
  onIndex: (index: number) => void;
  /** A finger is on the pad: the page around it should not scroll meanwhile. */
  onHold: (held: boolean) => void;
  /** True from the start of a drag until just after it ends: the lifted finger is not a tap. */
  draggingRef?: { current: boolean };
  page: (index: number, band: SharedValue<number>, top: boolean) => ReactNode;
  /** Set by the parent to turn one page with the animation (arrows, chips); bumped each request. */
  turnTo?: { index: number; at: number };
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const pos = useSharedValue(index);
  const start = useSharedValue(index);
  const turning = useRef(false);
  const around = usePageGestures();

  // A change from outside (a chip far away, another year) lands at once.
  useEffect(() => {
    if (!turning.current) pos.set(index);
  }, [index, pos]);

  const latest = useRef({ onIndex, onHold });
  useEffect(() => {
    latest.current = { onIndex, onHold };
  }, [onIndex, onHold]);

  /* eslint-disable react-hooks/refs */
  // The page turned by a button: the same spring as a released drag.
  useEffect(() => {
    if (!turnTo || Math.abs(turnTo.index - index) !== 1) return;
    if (reduceMotion) {
      latest.current.onIndex(turnTo.index);
      return;
    }
    turning.current = true;
    const done = () => {
      turning.current = false;
      latest.current.onIndex(turnTo.index);
    };
    pos.set(withSpring(turnTo.index, { ...PAGE_SPRING, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) scheduleOnRN(done);
    }));
    // Only a new request turns a page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnTo]);

  const gesture = useMemo(() => {
    const hold = (held: boolean) => latest.current.onHold(held);
    const begin = () => {
      turning.current = true;
      if (draggingRef) draggingRef.current = true;
    };
    // A browser still reports a click on the day under the pointer when it lifts.
    const release = () => setTimeout(() => {
      if (draggingRef) draggingRef.current = false;
    }, 60);
    const land = (goal: number) => {
      turning.current = false;
      latest.current.onIndex(goal);
    };
    return Gesture.Pan()
      .maxPointers(1)
      .activeOffsetY([-10, 10])
      .failOffsetX([-18, 18])
      .blocksExternalGesture(...around)
      .onBegin(() => {
        scheduleOnRN(hold, true);
      })
      .onStart(() => {
        start.set(pos.get());
        scheduleOnRN(begin);
      })
      .onUpdate((event) => {
        pos.set(dragPos(start.get(), index, event.translationY, height));
      })
      .onEnd((event) => {
        const speed = Math.max(-6, Math.min(6, (-event.velocityY / height) * 1.35));
        const goal = settlePage(pos.get(), index, speed);
        if (reduceMotion) {
          pos.set(goal);
          scheduleOnRN(land, goal);
          return;
        }
        pos.set(withSpring(goal, { ...PAGE_SPRING, velocity: speed, reduceMotion: ReduceMotion.Never }, (finished) => {
          if (finished) scheduleOnRN(land, goal);
        }));
      })
      .onFinalize(() => {
        scheduleOnRN(hold, false);
        scheduleOnRN(release);
      });
  }, [around, index, height, reduceMotion, pos, start, draggingRef]);
  /* eslint-enable react-hooks/refs */

  return (
    <View>
      <View pointerEvents="none" style={styles.rings}>
        {Array.from({ length: RINGS }, (_, ring) => (
          <View key={ring} style={[styles.ring, { backgroundColor: colors.border }]} />
        ))}
      </View>
      <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
        <View collapsable={false} style={{ height: height + 10 }}>
          <View pointerEvents="none" style={[styles.edge, { left: 10, right: 10, bottom: 0, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]} />
          <View pointerEvents="none" style={[styles.edge, { left: 5, right: 5, bottom: 4, backgroundColor: colors.background, borderColor: colors.border }]} />
          {[index + 1, index, index - 1].map((at) => (
            <Page key={at} at={at} top={at === index} layer={10 - (at - index)} pos={pos} height={height}>
              {(band) => page(at, band, at === index)}
            </Page>
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

function Page({ at, top, layer, pos, height, children }: {
  at: number;
  top: boolean;
  /** Earlier months lie above later ones, so a turned page comes back over the current one. */
  layer: number;
  pos: SharedValue<number>;
  height: number;
  children: (band: SharedValue<number>) => ReactNode;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  // Seconds since the page came to rest on top; far past the end when nothing should move.
  const band = useSharedValue(top ? 0 : 99);
  useEffect(() => {
    if (!top) {
      band.set(0);
      return;
    }
    if (reduceMotion) {
      band.set(99);
      return;
    }
    band.set(0);
    band.set(withTiming(BAND.start + 6 * BAND.row + BAND.grow, { duration: (BAND.start + 6 * BAND.row + BAND.grow) * 1000, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
  }, [top, reduceMotion, band]);

  const sheet = useAnimatedStyle(() => {
    const pose = pagePose(pos.get(), at);
    return {
      opacity: pose.hidden ? 0 : pose.opacity,
      transform: [{ perspective: 1100 }, { rotateX: `${pose.angle}deg` }, { scale: pose.scale }],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: pagePose(pos.get(), at).shade }));

  return (
    <Animated.View
      pointerEvents={top ? "auto" : "none"}
      accessibilityElementsHidden={!top}
      importantForAccessibility={top ? "auto" : "no-hide-descendants"}
      style={[styles.page, { height, zIndex: layer, backgroundColor: colors.surface, borderColor: colors.border }, sheet]}
    >
      {children(band)}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade, shade]}>
        <LinearGradient colors={["rgba(15,58,69,0.05)", "rgba(15,58,69,0.3)"]} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  rings: { flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 32, marginBottom: -6, zIndex: 3 },
  ring: { width: 6, height: 14, borderRadius: 3 },
  edge: { position: "absolute", height: 40, borderRadius: radii.card, borderWidth: 1 },
  page: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    overflow: "hidden",
    borderRadius: radii.card,
    borderWidth: 1,
    backfaceVisibility: "hidden",
    transformOrigin: "top",
  },
  shade: { borderRadius: radii.card },
});
