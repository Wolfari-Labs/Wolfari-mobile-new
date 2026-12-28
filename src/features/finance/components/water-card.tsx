import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedProps, useAnimatedReaction, useFrameCallback, useSharedValue, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { radii } from "@/shared/theme/tokens";
import { coinPose, COINS, pourWater, stepWater, stillWater, surfaceY, wavePath, type Water } from "../fund-water";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const COIN = "#f7b52c";
type Size = { width: number; height: number };

/**
 * The balance card with the money as water in it. Its level follows `balance` against `full`;
 * money coming in falls as coins, money going out leaves as a drop, and a sideways swipe sloshes
 * it. `children` gets the amount to show, which counts up or down with the water.
 */
export function WaterCard({ balance, full, children }: { balance: number; full: number; children: (shown: number) => ReactNode }) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const water = useSharedValue<Water>(stillWater(balance, full));
  const size = useSharedValue<Size>({ width: 0, height: 0 });
  const fullness = useSharedValue(full);
  const pull = useSharedValue(0);
  const held = useSharedValue(false);
  const rest = useSharedValue(true);
  const [running, setRunning] = useState(false);
  const [counted, setCounted] = useState(balance);

  const settle = () => {
    if (rest.get()) setRunning(false);
  };
  const frame = useFrameCallback((info) => {
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    const current = water.get();
    const next: Water = { ...current, coins: [] };
    // React Compiler can hoist a map callback onto the JS thread, where a UI worklet can't call it.
    for (const coin of current.coins) next.coins.push({ ...coin });
    // A finger on the card keeps the clock going even before it has pulled.
    const moving = stepWater(next, dt, { ...size.get(), full: fullness.get() }, pull.get()) || held.get();
    water.set(next);
    if (!moving && !rest.get()) {
      rest.set(true);
      scheduleOnRN(settle);
    }
  }, false);
  useEffect(() => {
    frame.setActive(running && !reduceMotion);
  }, [frame, running, reduceMotion]);
  const wake = () => {
    rest.set(false);
    setRunning(true);
  };

  useEffect(() => {
    fullness.set(full);
    if (reduceMotion) {
      water.set(stillWater(balance, full));
      return;
    }
    water.modify((value) => {
      "worklet";
      pourWater(value, balance, size.get().width);
      return value;
    });
    rest.set(false);
    // Starting the clock here is what an outside change asks for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRunning(true);
  }, [balance, full, reduceMotion, water, size, fullness, rest]);

  useAnimatedReaction(
    () => {
      const { shown, target } = water.get();
      return Math.abs(shown - target) < 1 ? target : Math.round(shown / 1000) * 1000;
    },
    (value, previous) => {
      if (value !== previous) scheduleOnRN(setCounted, value);
    },
  );

  const slosh = Gesture.Pan()
    .enabled(!reduceMotion)
    .maxPointers(1)
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onStart(() => {
      held.set(true);
      scheduleOnRN(wake);
    })
    .onUpdate((event) => {
      pull.set(Math.max(-30, Math.min(30, event.translationX * 0.24)));
    })
    .onFinalize(() => {
      held.set(false);
      pull.set(0);
    });

  return (
    <GestureDetector gesture={slosh} touchAction="pan-y">
      <View
        collapsable={false}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          size.set({ width, height });
        }}
        style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%">
          <Layer water={water} size={size} lift={7} pace={0.8} color={colors.primary} opacity={0.12} />
          <Layer water={water} size={size} lift={0} pace={1} color={colors.primary} opacity={0.2} />
          {Array.from({ length: COINS }, (_, index) => (
            <Coin key={index} index={index} water={water} ring={colors.primary} />
          ))}
          <Drop water={water} size={size} color={colors.primary} />
        </Svg>
        </View>
        {children(reduceMotion ? balance : counted)}
      </View>
    </GestureDetector>
  );
}

function Layer({ water, size, lift, pace, color, opacity }: { water: SharedValue<Water>; size: SharedValue<Size>; lift: number; pace: number; color: string; opacity: number }) {
  const props = useAnimatedProps(() => ({ d: wavePath(water.get(), { ...size.get(), full: 1 }, lift, pace) }));
  return <AnimatedPath animatedProps={props} fill={color} fillOpacity={opacity} />;
}

function Coin({ index, water, ring }: { index: number; water: SharedValue<Water>; ring: string }) {
  const coin = useAnimatedProps(() => {
    const pose = coinPose(water.get(), index);
    return { cx: pose.x, cy: pose.y, opacity: pose.opacity };
  });
  const ripple = useAnimatedProps(() => {
    const pose = coinPose(water.get(), index);
    return { cx: pose.x, cy: pose.at, rx: pose.ring, ry: pose.ring ? 3 + (pose.ring - 10) * 0.19 : 0, opacity: pose.ringOpacity };
  });
  return (
    <>
      <AnimatedEllipse animatedProps={ripple} fill="none" stroke={ring} strokeWidth={2} />
      <AnimatedCircle animatedProps={coin} r={11} fill={COIN} stroke="#ffffff" strokeWidth={3} />
    </>
  );
}

/** Money spent: a drop leaves the water through the bottom of the card. */
function Drop({ water, size, color }: { water: SharedValue<Water>; size: SharedValue<Size>; color: string }) {
  const props = useAnimatedProps(() => {
    const { drop, share } = water.get();
    const { width, height } = size.get();
    if (drop < 0) return { cx: 0, cy: -40, opacity: 0 };
    const top = surfaceY(share, height);
    return { cx: width * 0.5, cy: top + (height + 20 - top) * drop * drop, opacity: 1 - drop * 0.4 };
  });
  return <AnimatedCircle animatedProps={props} r={8} fill={color} />;
}

const styles = StyleSheet.create({
  card: { gap: 12, overflow: "hidden", borderRadius: radii.card, borderWidth: 1, padding: 16 },
});
