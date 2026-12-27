import { createContext, useContext, useState, type PropsWithChildren } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { moneyLabel } from "@/features/trips/model/local-parity";
import { badgeScale, fundShare, photoDrop, rowShown } from "./intro-steps";

export type Steps = {
  /** Where the pages stand, 0 to 2. */
  p: SharedValue<number>;
  /** Milliseconds into the entrance of the first page. */
  intro: SharedValue<number>;
  width: number;
};
const StepsContext = createContext<Steps | null>(null);
export const StepsProvider = StepsContext.Provider;

function useSteps() {
  const steps = useContext(StepsContext);
  if (!steps) throw new Error("StepsProvider is required.");
  return steps;
}

/** A layer that travels `by` more than its page, so the page gains depth while it is swiped. */
export function Drift({ step, by, style, children }: PropsWithChildren<{ step: number; by: number; style?: StyleProp<ViewStyle> }>) {
  const { p, width } = useSteps();
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: (step - p.get()) * width * by }] }));
  return <Animated.View style={[style, move]}>{children}</Animated.View>;
}

/** A photo that falls onto the first page. */
export function Drop({ index, children }: PropsWithChildren<{ index: number }>) {
  const { intro } = useSteps();
  const fall = useAnimatedStyle(() => {
    const { opacity, y, scale, angle } = photoDrop(intro.get(), index);
    return { opacity, transform: [{ translateY: y }, { rotate: `${angle}deg` }, { scale }] };
  });
  return <Animated.View style={fall}>{children}</Animated.View>;
}

/** One line of the sample day. */
export function DayRow({ index, children }: PropsWithChildren<{ index: number }>) {
  const { p } = useSteps();
  const enter = useAnimatedStyle(() => {
    const shown = rowShown(p.get(), index);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 16 }] };
  });
  return <Animated.View style={enter}>{children}</Animated.View>;
}

/** The amount in the sample fund, counting up as the page comes in. */
export function FundTotal({ total }: { total: number }) {
  const { p } = useSteps();
  const [percent, setPercent] = useState(0);
  useAnimatedReaction(
    () => Math.round(fundShare(p.get()) * 100),
    (now, before) => {
      if (now !== before) scheduleOnRN(setPercent, now);
    },
  );
  return <Text className="font-display text-[28px] text-ink">{moneyLabel((total * percent) / 100)}</Text>;
}

/** The bar under it: four fifths of the plan. */
export function FundBar() {
  const { p } = useSteps();
  const width = useSharedValue(0);
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: (fundShare(p.get()) - 1) * width.get() }] }));
  return (
    <View className="h-2 overflow-hidden rounded-full bg-surface-sunken">
      <Animated.View onLayout={(event) => width.set(event.nativeEvent.layout.width)} style={[{ width: "80%", height: "100%" }, fill]}>
        <View className="flex-1 rounded-full bg-primary" />
      </Animated.View>
    </View>
  );
}

export function PopIn({ index, children }: PropsWithChildren<{ index: number }>) {
  const { p } = useSteps();
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: badgeScale(p.get(), index) }] }));
  return <Animated.View style={pop}>{children}</Animated.View>;
}
