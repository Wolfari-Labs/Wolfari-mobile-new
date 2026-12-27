import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { Text } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";

const AnimatedPath = Animated.createAnimatedComponent(Path);
export type ViewRef = ComponentRef<typeof View>;
const ALWAYS = { reduceMotion: ReduceMotion.Never };
const OUT = Easing.out(Easing.cubic);
/** Length of the tick below, in its own units. */
const TICK = 15;

/** The round box of one item: it fills from the middle, the tick is drawn and a ring runs out. */
export function PackingCheck({ checked, label, disabled, boxRef, onPress }: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  boxRef: (view: ViewRef | null) => void;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const fill = useSharedValue(checked ? 1 : 0);
  const tick = useSharedValue(checked ? 1 : 0);
  const ring = useSharedValue(1);
  const was = useRef(checked);
  useEffect(() => {
    if (was.current === checked) return;
    was.current = checked;
    if (reduceMotion) {
      fill.set(Number(checked));
      tick.set(Number(checked));
    } else if (checked) {
      fill.set(withSequence(withTiming(1.2, { duration: 200, easing: OUT, ...ALWAYS }), withTiming(1, { duration: 160, ...ALWAYS })));
      tick.set(withDelay(130, withTiming(1, { duration: 230, easing: OUT, ...ALWAYS }), ReduceMotion.Never));
      ring.set(0);
      ring.set(withTiming(1, { duration: 460, easing: OUT, ...ALWAYS }));
    } else {
      tick.set(withTiming(0, { duration: 110, ...ALWAYS }));
      fill.set(withTiming(0, { duration: 200, easing: OUT, ...ALWAYS }));
    }
  }, [checked, fill, reduceMotion, ring, tick]);
  const disc = useAnimatedStyle(() => ({ opacity: fill.get() > 0.01 ? 1 : 0, transform: [{ scale: fill.get() }] }));
  const wave = useAnimatedStyle(() => ({ opacity: ring.get() >= 1 ? 0 : 0.55 * (1 - ring.get()), transform: [{ scale: 1 + ring.get() * 0.9 }] }));
  const line = useAnimatedProps(() => ({ strokeDashoffset: TICK * (1 - tick.get()), strokeOpacity: tick.get() > 0.01 ? 1 : 0 }));
  return (
    <Pressable
      ref={boxRef}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={onPress}
      className="h-6 w-6 items-center justify-center rounded-full border-2 border-input bg-surface"
    >
      <Animated.View pointerEvents="none" style={[styles.disc, { borderWidth: 2, borderColor: colors.primary }, wave]} />
      <Animated.View pointerEvents="none" style={[styles.disc, { backgroundColor: colors.primary }, disc]} />
      <View pointerEvents="none" style={styles.tick}>
        <Svg width={14} height={14} viewBox="0 0 14 14">
          <AnimatedPath animatedProps={line} d="M2 7.6 L5.4 11 L12 3.4" stroke={colors.primaryForeground} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[TICK, TICK]} fill="none" />
        </Svg>
      </View>
    </Pressable>
  );
}

/** The name of an item: the line through it is drawn from left to right, and taken back the same way. */
export function PackingName({ name, packed }: { name: string; packed: boolean }) {
  const { reduceMotion } = useAccessibilityPreferences();
  const [shown, setShown] = useState({ packed, moving: false });
  if (shown.packed !== packed) setShown({ packed, moving: !reduceMotion });
  const done = useSharedValue(packed ? 1 : 0);
  const width = useSharedValue(0);
  useEffect(() => {
    const goal = Number(packed);
    if (reduceMotion) {
      done.set(goal);
      return;
    }
    if (!shown.moving) return;
    done.set(
      withTiming(goal, { duration: packed ? 340 : 220, easing: Easing.inOut(Easing.quad), ...ALWAYS }, (finished) => {
        if (finished) scheduleOnRN(setShown, { packed, moving: false });
      }),
    );
  }, [done, packed, reduceMotion, shown.moving]);
  const left = useAnimatedStyle(() => ({ width: done.get() * width.get() }));
  const right = useAnimatedStyle(() => ({ left: done.get() * width.get(), width: (1 - done.get()) * width.get() }));
  const back = useAnimatedStyle(() => ({ left: -done.get() * width.get(), width: width.get() }));
  const whole = useAnimatedStyle(() => ({ width: width.get() }));
  const text = (struck: boolean) => (
    <Text weight="semibold" className={struck ? "text-muted-foreground line-through" : "text-ink"} numberOfLines={2}>
      {name}
    </Text>
  );
  return (
    <View onLayout={(event) => width.set(event.nativeEvent.layout.width)}>
      <View style={shown.moving && styles.hidden}>{text(packed)}</View>
      {shown.moving && (
        <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.clip, left]}>
            <Animated.View style={whole}>{text(true)}</Animated.View>
          </Animated.View>
          <Animated.View style={[styles.clip, right]}>
            <Animated.View style={[styles.within, back]}>{text(false)}</Animated.View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

/** Closes over its content and opens again, so the rows below move up instead of jumping. */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const { reduceMotion } = useAccessibilityPreferences();
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const part = useSharedValue(open ? 1 : 0);
  // Until it is measured, a row that opens takes about this much.
  const height = useSharedValue(61);
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    const close = () => setMounted(false);
    part.set(
      withTiming(Number(open), { duration: reduceMotion ? 0 : 320, easing: Easing.inOut(Easing.cubic), ...ALWAYS }, (finished) => {
        if (finished && !open) scheduleOnRN(close);
      }),
    );
  }, [open, part, reduceMotion]);
  const inner = useAnimatedStyle(() => ({ marginBottom: (part.get() - 1) * height.get(), opacity: Math.min(1, part.get() * 1.4) }));
  if (!mounted) return null;
  return (
    <View
      aria-hidden={!open}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      pointerEvents={open ? "auto" : "none"}
      style={styles.fold}
    >
      <Animated.View
        onLayout={(event) => {
          if (event.nativeEvent.layout.height > 0) height.set(event.nativeEvent.layout.height);
        }}
        style={inner}
      >
        {children}
      </Animated.View>
    </View>
  );
}

/** The frame around the rows of one category: it stays until they have folded away. */
export function FoldBox({ open, children }: { open: boolean; children: ReactNode }) {
  const [framed, setFramed] = useState(open);
  if (open && !framed) setFramed(true);
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setFramed(false), 320);
    return () => clearTimeout(timer);
  }, [open]);
  return <View className={cn("overflow-hidden rounded-xl border", framed ? "border-border bg-surface" : "-mb-0.5 border-transparent")}>{children}</View>;
}

/** A number that rolls up when it grows and down when it gets smaller. */
export function RollingNumber({ value, height, children }: { value: number; height: number; children: (value: number) => ReactNode }) {
  const { reduceMotion } = useAccessibilityPreferences();
  const [roll, setRoll] = useState({ now: value, before: value, turn: 0 });
  if (roll.now !== value) setRoll({ now: value, before: roll.now, turn: roll.turn + 1 });
  const at = useSharedValue(0);
  useEffect(() => {
    at.set(reduceMotion ? roll.turn : withTiming(roll.turn, { duration: 340, easing: OUT, ...ALWAYS }));
  }, [at, reduceMotion, roll.turn]);
  const way = roll.now >= roll.before ? 1 : -1;
  const turn = roll.turn;
  const next = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(1, Math.max(0, turn - at.get())) * height * way }] }));
  const old = useAnimatedStyle(() => ({ transform: [{ translateY: (Math.min(1, Math.max(0, turn - at.get())) - 1) * height * way }] }));
  return (
    <View style={[styles.fold, { height }]}>
      <Animated.View style={next}>{children(roll.now)}</Animated.View>
      {roll.before !== roll.now && (
        <Animated.View aria-hidden style={[styles.over, old]}>
          {children(roll.before)}
        </Animated.View>
      )}
    </View>
  );
}

/** The card at the top: how much is packed, with a passing light once everything is. */
export function PackedCard({ done, landed, total, barRef }: {
  /** For screen readers: what is packed now. */
  done: number;
  /** What the bar shows: an item counts once its dot has reached the bar. */
  landed: number;
  total: number;
  barRef: (view: ViewRef | null) => void;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const part = total ? landed / total : 0;
  const bar = useSharedValue(part);
  const light = useSharedValue(1);
  const width = useSharedValue(0);
  const was = useRef(landed);
  useEffect(() => {
    if (was.current === landed) {
      bar.set(part);
      return;
    }
    const up = landed > was.current;
    was.current = landed;
    if (reduceMotion) {
      bar.set(part);
      return;
    }
    bar.set(withSpring(part, { stiffness: 180, damping: 17, mass: 1, ...ALWAYS }));
    if (up && part === 1) {
      light.set(0);
      light.set(withDelay(220, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad), ...ALWAYS }), ReduceMotion.Never));
    }
  }, [bar, landed, light, part, reduceMotion]);
  const filled = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, bar.get())) * 100}%` }));
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.022 * Math.sin(Math.PI * light.get()) }] }));
  const beam = useAnimatedStyle(() => {
    const p = light.get();
    return { opacity: p <= 0 || p >= 1 ? 0 : 1, transform: [{ translateX: interpolate(p, [0, 1], [-140, width.get() + 40]) }, { rotate: "14deg" }] };
  });
  const digits = (value: number) => (
    <Text weight="extrabold" style={styles.count} className="text-[26px] leading-[36px] tracking-[-0.5px] text-ink">
      {value}
    </Text>
  );
  return (
    <Animated.View style={pulse}>
      <View
        accessible
        accessibilityLabel={`Đã xếp ${done} trên ${total} món`}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        className="gap-2 overflow-hidden rounded-card bg-sun-soft p-4"
      >
        <Text size="xs" weight="extrabold" className="uppercase tracking-[1.3px] text-sun-soft-foreground">
          Hành lý của nhóm
        </Text>
        <View className="flex-row">
          <RollingNumber value={landed} height={36}>
            {digits}
          </RollingNumber>
          <Text weight="extrabold" style={styles.count} className="text-[26px] leading-[36px] tracking-[-0.5px] text-ink">{`/${total} món đã xếp`}</Text>
        </View>
        <View ref={barRef} collapsable={false} className="h-2 overflow-hidden rounded-full bg-surface">
          <Animated.View style={[styles.bar, { backgroundColor: colors.primary }, filled]} />
        </View>
        <Animated.View pointerEvents="none" style={[styles.beam, beam]}>
          <LinearGradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.6)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

type Spot = { x: number; y: number };
export type DotFlight = { id: number; from: Spot; to: Spot };

/** A green dot that carries one packed item from its box to the end of the bar. */
export function FlyingDot({ id, from, to, onLand }: DotFlight & { onLand: (id: number) => void }) {
  const { colors } = useTheme();
  const clock = useSharedValue(0);
  useEffect(() => {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    clock.set(
      withDelay(
        90,
        withTiming(1, { duration: Math.max(320, Math.min(560, 260 + far * 0.6)), easing: Easing.inOut(Easing.quad), ...ALWAYS }, (finished) => {
          if (finished) scheduleOnRN(onLand, id);
        }),
        ReduceMotion.Never,
      ),
    );
  }, [clock, from, id, onLand, to]);
  const style = useAnimatedStyle(() => {
    const p = clock.get();
    // Swings out to the left of the straight way, then up into the bar.
    const bend = Math.sin(Math.PI * p) * -26;
    return {
      opacity: p <= 0 ? 0 : 1,
      transform: [{ translateX: from.x + (to.x - from.x) * p * p + bend - 5 }, { translateY: from.y + (to.y - from.y) * p - 5 }, { scale: 1.15 - 0.4 * p }],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.dot, { backgroundColor: colors.primary }, style]} />;
}

const styles = StyleSheet.create({
  disc: { position: "absolute", top: -2, left: -2, width: 24, height: 24, borderRadius: 12 },
  tick: { position: "absolute", top: 3, left: 3 },
  hidden: { opacity: 0 },
  clip: { position: "absolute", top: 0, bottom: 0, left: 0, overflow: "hidden" },
  within: { position: "absolute", top: 0 },
  fold: { overflow: "hidden" },
  over: { position: "absolute", top: 0, left: 0, right: 0 },
  count: { fontVariant: ["tabular-nums"] },
  bar: { height: "100%", borderRadius: 999 },
  beam: { position: "absolute", top: -40, bottom: -40, left: 0, width: 90 },
  dot: { position: "absolute", top: 0, left: 0, width: 10, height: 10, borderRadius: 5 },
});
