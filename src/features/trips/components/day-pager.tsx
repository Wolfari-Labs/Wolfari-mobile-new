import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { dayAt, DAY_GAP, DAY_SPRING, daysInView, dragDay, goToDay, rowTrail, settleDay, type DayPlace, type DayTrack } from "../model/day-swipe";

type Chip = { slot: number; chip: number };

export type DayPager = {
  /** The slot in view, with fractions while the cards move. */
  at: SharedValue<number>;
  /** The chip of the chosen day and of the days still on their way out, for the pill above. */
  chips: SharedValue<{ chosen: Chip; trail: Chip[]; last: number }>;
  track: DayTrack;
  order: string[];
  goalRef: RefObject<number>;
  /** The slot the current movement started in: only cards that arrive trail their rows. */
  origin: SharedValue<number>;
  /** A card was just swiped: a browser still reports a click on the row under the pointer. */
  sweptRef: RefObject<boolean>;
  settled: () => void;
  onDay: (day: string) => void;
  reduceMotion: boolean;
};

/**
 * Keeps the day cards and the day chips on the same clock. `order` is every day of the row of chips.
 * Until `ready` the chosen day may still change by itself: it is then shown without a movement.
 */
export function useDayPager(order: string[], day: string, onDay: (day: string) => void, ready: boolean): DayPager {
  const { reduceMotion } = useAccessibilityPreferences();
  const [track, setTrack] = useState<DayTrack>({ day, slot: 0, trail: [] });
  const [steady, setSteady] = useState(ready);
  const at = useSharedValue(0);
  const goalRef = useRef(0);
  const origin = useSharedValue(0);
  const sweptRef = useRef(false);
  const last = order.length - 1;
  const chips = useSharedValue<{ chosen: Chip; trail: Chip[]; last: number }>({ chosen: { slot: 0, chip: Math.max(0, order.indexOf(day)) }, trail: [], last });

  if (steady !== ready) setSteady(ready);
  let now = track;
  if (track.day !== day) {
    // `steady` still holds the state of the last render: the first loaded day does not slide in.
    now = steady && ready ? goToDay(track, order, day) : { day, slot: track.slot, trail: [] };
    if (reduceMotion) now = { ...now, trail: [] };
    setTrack(now);
  }

  const settled = useCallback(() => setTrack((old) => (old.trail.length ? { ...old, trail: [] } : old)), []);
  const key = order.join();
  useEffect(() => {
    const chipOf = (place: DayPlace) => ({ slot: place.slot, chip: Math.max(0, order.indexOf(place.day)) });
    chips.set({ chosen: chipOf(track), trail: track.trail.map(chipOf), last });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the days in `order`
  }, [chips, key, last, track]);
  useEffect(() => {
    // A released swipe is already on its way there.
    if (goalRef.current === track.slot) return;
    origin.set(goalRef.current);
    goalRef.current = track.slot;
    if (reduceMotion) {
      at.set(track.slot);
      return;
    }
    at.set(
      withSpring(track.slot, { ...DAY_SPRING, reduceMotion: ReduceMotion.Never }, (finished) => {
        if (finished) scheduleOnRN(settled);
      }),
    );
  }, [at, origin, reduceMotion, settled, track.slot]);

  return { at, chips, track: now, order, goalRef, origin, sweptRef, settled, onDay, reduceMotion };
}

type Motion = { at: SharedValue<number>; from: SharedValue<number>; slot: number };
const MotionContext = createContext<Motion | null>(null);

/**
 * The card of the chosen day: a sideways swipe brings in the day before or after it, under the
 * finger. The neighbours are drawn a moment after the card has come to rest, so nothing waits for them.
 */
export function DayCards({ pager, children }: { pager: DayPager; children: (day: string) => ReactNode }) {
  const { at, track, order, goalRef, origin, sweptRef, settled, onDay, reduceMotion } = pager;
  const { width: page } = useWindowDimensions();
  const width = useSharedValue(page - 40);
  const from = useSharedValue(at.get());
  const heights = useSharedValue<Record<number, number>>({});
  const measured = useRef<Record<number, number>>({});
  const report = useCallback(
    (at: number, height: number) => {
      if (height <= 0 || measured.current[at] === height) return;
      measured.current = { ...measured.current, [at]: height };
      heights.set(measured.current);
    },
    [heights],
  );
  const [nearTo, setNearTo] = useState<number>();
  useEffect(() => {
    const timer = setTimeout(() => setNearTo(track.slot), 380);
    return () => clearTimeout(timer);
  }, [track.slot]);

  const chip = order.indexOf(track.day);
  const first = chip > 0 ? track.slot - 1 : track.slot;
  const last = chip < order.length - 1 ? track.slot + 1 : track.slot;
  const slot = track.slot;
  const latest = useRef({ track, order, onDay });
  useEffect(() => {
    latest.current = { track, order, onDay };
  });

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    const started = () => {
      sweptRef.current = true;
    };
    const ended = () => setTimeout(() => (sweptRef.current = false), 60);
    const land = (next: number) => {
      const { track: now, order: days, onDay: change } = latest.current;
      const day = dayAt(now, days, next);
      goalRef.current = next;
      if (day && day !== now.day) change(day);
    };
    return Gesture.Pan()
      .enabled(order.length > 1)
      .maxPointers(1)
      .activeOffsetX([-12, 12])
      .failOffsetY([-12, 12])
      .onStart(() => {
        from.set(at.get());
        origin.set(slot);
        scheduleOnRN(started);
      })
      .onUpdate((event) => {
        at.set(dragDay(from.get(), event.translationX, width.get() + DAY_GAP, first, last));
      })
      .onEnd((event) => {
        const next = settleDay(at.get(), slot, event.velocityX, first, last);
        scheduleOnRN(land, next);
        if (reduceMotion) {
          at.set(next);
          return;
        }
        at.set(
          withSpring(next, { ...DAY_SPRING, velocity: -event.velocityX / (width.get() + DAY_GAP), reduceMotion: ReduceMotion.Never }, (finished) => {
            if (finished) scheduleOnRN(settled);
          }),
        );
      })
      .onFinalize(() => {
        scheduleOnRN(ended);
      });
  }, [at, first, from, goalRef, last, order.length, origin, reduceMotion, settled, slot, sweptRef, width]);
  /* eslint-enable react-hooks/refs */

  const box = useAnimatedStyle(() => {
    const known = heights.get();
    const low = Math.floor(at.get());
    const p = at.get() - low;
    const a = known[low] ?? known[low + 1];
    const b = known[low + 1] ?? a;
    // Not measured yet: the card in the flow gives the height.
    if (a === undefined) return {};
    return { height: p > 0 ? a + (b - a) * p : a };
  });

  const places = daysInView(track, order, nearTo === track.slot);
  return (
    <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
      <Animated.View
        collapsable={false}
        onLayout={(event) => {
          const size = event.nativeEvent.layout.width;
          if (size > 0) width.set(size);
        }}
        style={box}
      >
        {places.map((place) => (
          <DayCard key={place.day} place={place} chosen={place.day === track.day} at={at} origin={origin} width={width} onHeight={report}>
            {children(place.day)}
          </DayCard>
        ))}
      </Animated.View>
    </GestureDetector>
  );
}

function DayCard({ place, chosen, at, origin, width, onHeight, children }: {
  place: DayPlace;
  chosen: boolean;
  at: SharedValue<number>;
  origin: SharedValue<number>;
  width: SharedValue<number>;
  onHeight: (slot: number, height: number) => void;
  children: ReactNode;
}) {
  const { slot } = place;
  const size = useRef(0);
  // The same card may get another slot.
  useEffect(() => onHeight(slot, size.current), [onHeight, slot]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (slot - at.get()) * (width.get() + DAY_GAP) }] }));
  const motion = useMemo(() => ({ at, from: origin, slot }), [at, origin, slot]);
  return (
    <Animated.View
      pointerEvents={chosen ? "auto" : "none"}
      aria-hidden={!chosen}
      accessibilityElementsHidden={!chosen}
      importantForAccessibility={chosen ? "auto" : "no-hide-descendants"}
      onLayout={(event) => {
        size.current = event.nativeEvent.layout.height;
        onHeight(slot, size.current);
      }}
      style={[!chosen && styles.aside, style]}
    >
      <MotionContext.Provider value={motion}>{children}</MotionContext.Provider>
    </Animated.View>
  );
}

/** Row `index` of a day card: it arrives a little after the rows above it. */
export function DayRow({ index, children }: { index: number; children: ReactNode }) {
  const motion = useContext(MotionContext);
  return motion && index > 0 ? (
    <TrailingRow motion={motion} index={index}>
      {children}
    </TrailingRow>
  ) : (
    <View>{children}</View>
  );
}

function TrailingRow({ motion, index, children }: { motion: Motion; index: number; children: ReactNode }) {
  const { at, from, slot } = motion;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: from.get() === slot ? 0 : rowTrail(at.get(), slot, index) }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** A line under the day cards: out of the way while they move, as their height changes with them. */
export function DayFoot({ pager, children }: { pager: DayPager; children: ReactNode }) {
  const { at } = pager;
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - 4 * Math.abs(at.get() - Math.round(at.get()))) }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  aside: { position: "absolute", top: 0, left: 0, right: 0 },
});
