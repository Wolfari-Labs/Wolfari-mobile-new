import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { PLANE_PATH } from "@/features/shell/plane-path";
import { part } from "@/features/shell/model/page-flight";
import { useTheme } from "@/shared/theme/theme-provider";
import { fonts } from "@/shared/theme/tokens";
import { Press } from "@/shared/ui/press";
import { barPose, labelPose, STEPS, tipPose } from "./intro-steps";

const GAP = 8;
const LABELS = ["Bắt đầu", "Tiếp tục", "Tạo tài khoản"];

function Bar({ p, index, width }: { p: SharedValue<number>; index: number; width: SharedValue<number> }) {
  const { colors } = useTheme();
  const box = useAnimatedStyle(() => ({ width: width.get() }));
  const fill = useAnimatedStyle(() => {
    const share = barPose(p.get(), index).fill;
    // An empty bar is hidden: rounding to pixels could leave its edge as a dot.
    return { opacity: share > 0 ? 1 : 0, transform: [{ translateX: (share - 1) * width.get() }] };
  });
  const past = useAnimatedStyle(() => ({ opacity: barPose(p.get(), index).past }));
  return (
    <Animated.View style={[{ height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: colors.surfaceSunken }, box]}>
      <Animated.View style={[{ flex: 1, borderRadius: 3, overflow: "hidden", backgroundColor: colors.primary }, fill]}>
        <Animated.View style={[{ flex: 1, backgroundColor: colors.ink }, past]} />
      </Animated.View>
    </Animated.View>
  );
}

/** The three bars fill under the finger, drawn along by the plane of the logo; "Bỏ qua" makes room for itself from the second page on. */
export function StepTrack({ p, width: row, near, onSkip }: { p: SharedValue<number>; width: number; near: number; onSkip: () => void }) {
  const skip = useSharedValue(61);
  const taken = useDerivedValue(() => skip.get() * part(p.get(), 0, 0.7));
  const bar = useDerivedValue(() => (row - taken.get() - GAP * (STEPS - 1)) / STEPS);
  const room = useAnimatedStyle(() => ({ width: taken.get(), opacity: part(p.get(), 0.5, 1) }));
  const tip = useAnimatedStyle(() => {
    const { x, opacity } = tipPose(p.get(), bar.get(), GAP);
    return { opacity, transform: [{ translateX: x }] };
  });
  return (
    <View className="h-11 flex-row items-center">
      <View accessible accessibilityLabel={`Bước ${near + 1} trên ${STEPS}`} className="flex-1 flex-row" style={{ gap: GAP }}>
        {LABELS.map((label, index) => (
          <Bar key={label} p={p} index={index} width={bar} />
        ))}
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: -13, top: -10.5 }, tip]}>
          <Svg width={26} height={26} viewBox="0 0 48 48">
            <Path d={PLANE_PATH} fill="#1BA6A8" />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View
        pointerEvents={near ? "auto" : "none"}
        accessibilityElementsHidden={!near}
        importantForAccessibility={near ? "auto" : "no-hide-descendants"}
        aria-hidden={!near}
        style={[{ height: 44, overflow: "hidden" }, room]}
      >
        <View className="absolute right-0 w-40 items-end">
          <Pressable
            accessibilityRole="button"
            disabled={!near}
            onPress={onSkip}
            onLayout={(event) => skip.set(event.nativeEvent.layout.width)}
            className="min-h-11 justify-center pl-3 active:opacity-70"
          >
            <Text className="font-sans-semibold text-[15px] text-muted-foreground">Bỏ qua</Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

function Label({ p, index }: { p: SharedValue<number>; index: number }) {
  const { colors } = useTheme();
  const slide = useAnimatedStyle(() => {
    const { opacity, x } = labelPose(p.get(), index);
    return { opacity, transform: [{ translateX: x }] };
  });
  return <Animated.Text style={[{ position: "absolute", fontFamily: fonts.semibold, fontSize: 16, color: colors.primaryForeground }, slide]}>{LABELS[index]}</Animated.Text>;
}

/** One button for the three pages; its label slides over to the next one with the page. */
export function StepButton({ p, near, onPress }: { p: SharedValue<number>; near: number; onPress: () => void }) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={LABELS[near]}
      onPress={onPress}
      className="self-stretch"
      face="min-h-[52px] items-center justify-center overflow-hidden rounded-full bg-primary"
    >
      {LABELS.map((label, index) => (
        <Label key={label} p={p} index={index} />
      ))}
    </Press>
  );
}
