import { useIsFocused } from "expo-router";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, type PropsWithChildren } from "react";
import { useWindowDimensions } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

import { ARRIVAL_MS, arrivalDirection, arrivalOffset } from "./arrival-motion";

export type Arrival = {
  /** 0 to 1 while the page arrives, 1 at rest. */
  clock: SharedValue<number>;
  /** The same for the blocks that show loaded data: it starts once the data is there. */
  dataClock: SharedValue<number>;
  /** 1: blocks come from the right, -1: from the left, 0: they rise from below. */
  direction: SharedValue<number>;
  scrollY: SharedValue<number>;
};

/** How far below its place a rising block starts, in points. */
const RISE = 64;

const ArrivalContext = createContext<Arrival | null>(null);
export const ArrivalProvider = ArrivalContext.Provider;

type Group = {
  /** Records the page now shown and returns the one before it. */
  enter: (order: number) => number | undefined;
  reduceMotion: boolean;
  /** The first page of the group rises into place instead of just being there. */
  riseFirst: boolean;
};
const GroupContext = createContext<Group>({ enter: () => undefined, reduceMotion: true, riseFirst: false });

/** Holds the pages of one bar of tabs, so each page knows which side the last one was on. */
export function TabGroup({ reduceMotion, riseFirst = false, children }: PropsWithChildren<{ reduceMotion: boolean; riseFirst?: boolean }>) {
  const last = useRef<number | undefined>(undefined);
  const enter = useCallback((order: number) => {
    const from = last.current;
    last.current = order;
    return from;
  }, []);
  const group = useMemo(() => ({ enter, reduceMotion, riseFirst }), [enter, reduceMotion, riseFirst]);
  return <GroupContext.Provider value={group}>{children}</GroupContext.Provider>;
}

/**
 * Starts the arrival of a tab page each time another tab gives way to it. `order` is the place of
 * the tab in the bar. Pages read their data again on every visit (`useResource`), so such a page
 * passes `loaded`: its `late` blocks wait for the fresh data, then fly in with it.
 * Pass the result to `Screen` and wrap the page's blocks in `FlyIn`.
 */
export function useTabArrival(order: number, loaded?: boolean): Arrival {
  const focused = useIsFocused();
  const { enter, reduceMotion, riseFirst } = useContext(GroupContext);
  /** "stale": the data on screen is from the last visit. "waiting": cleared, the new one is on its way. */
  const load = useRef<"idle" | "stale" | "waiting">("idle");
  const clock = useSharedValue(1);
  const dataClock = useSharedValue(1);
  const direction = useSharedValue(0);
  const scrollY = useSharedValue(0);
  useLayoutEffect(() => {
    if (!focused) return;
    const last = enter(order);
    const from = arrivalDirection(last, order);
    if (reduceMotion || (!from && !(riseFirst && last === undefined))) return;
    direction.set(from);
    clock.set(0);
    clock.set(run());
    if (loaded === undefined) return;
    load.current = loaded ? "stale" : "waiting";
    dataClock.set(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a tab change starts an arrival
  }, [focused]);
  useLayoutEffect(() => {
    if (!loaded) {
      if (load.current === "stale") load.current = "waiting";
    } else if (load.current === "waiting") {
      load.current = "idle";
      dataClock.set(run());
    }
  }, [dataClock, loaded]);
  return { clock, dataClock, direction, scrollY };
}

const run = () => withTiming(1, { duration: ARRIVAL_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never });

/** A page whose blocks rise into place, driven by a clock from outside. */
export function useRiseArrival(clock: SharedValue<number>): Arrival {
  const direction = useSharedValue(0);
  const scrollY = useSharedValue(0);
  return { clock, dataClock: clock, direction, scrollY };
}

/** For a page that shows nothing before its data: every block waits for it. */
export const whenLoaded = (arrival: Arrival): Arrival => ({ ...arrival, clock: arrival.dataClock });

/** Returned as they are, so Reanimated sees no change while the page scrolls. */
const STILL = { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }] };
const OUTSIDE = { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };

/**
 * One block of a tab page. Must be a direct child of the page (fragments are fine), as it measures
 * its own place there. Blocks outside the visible part stay still, so long lists cost nothing.
 * `late` marks a block made of loaded data.
 */
export function FlyIn({ children, late }: PropsWithChildren<{ late?: boolean }>) {
  const arrival = useContext(ArrivalContext);
  return arrival ? <Flying arrival={arrival} late={late}>{children}</Flying> : <>{children}</>;
}

function Flying({ arrival, late = false, children }: PropsWithChildren<{ arrival: Arrival; late?: boolean }>) {
  const { direction, scrollY } = arrival;
  const clock = late ? arrival.dataClock : arrival.clock;
  const { width, height } = useWindowDimensions();
  const frame = useSharedValue<{ y: number; height: number } | null>(null);
  const style = useAnimatedStyle(() => {
    const now = clock.get();
    if (now >= 1) return STILL;
    const place = frame.get();
    // Not measured yet: wait outside rather than flash in place.
    if (!place) return OUTSIDE;
    const at = place.y - scrollY.get();
    if (at > height || at + place.height < 0) return STILL;
    const away = arrivalOffset(now, Math.max(0, at));
    if (direction.get() === 0) return { opacity: Math.min(1, (1 - away) * 2), transform: [{ translateX: 0 }, { translateY: RISE * away }] };
    return { opacity: 1, transform: [{ translateX: direction.get() * width * away }, { translateY: 0 }] };
  });
  return (
    <Animated.View
      onLayout={(event) => {
        const { y, height: size } = event.nativeEvent.layout;
        // Browsers report an empty box while the tab is hidden; keep the real one.
        if (size <= 0) return;
        frame.set({ y, height: size });
      }}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
