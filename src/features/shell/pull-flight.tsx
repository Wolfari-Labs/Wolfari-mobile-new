import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type PropsWithChildren, type ReactElement } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { part } from "./model/page-flight";
import { PULL_ENOUGH, PULL_ROOM, PULL_SPRING, pulledShare, pulledTo, pullPlane, pullTrail } from "./model/pull-path";
import { PLANE_PATH } from "./plane-path";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const TRAIL = "#f7b52c";
const EXIT_MS = 520;
const LOOP_MS = 1250;
const NEVER = { reduceMotion: ReduceMotion.Never };

/** A page that comes down under the finger, with the plane in the room above it. */
export type PullFlight = {
  y: SharedValue<number>;
  scrollY: SharedValue<number>;
  /** The scroll itself, and the pull that starts at the top of it. */
  scroll: ReturnType<typeof Gesture.Native>;
  drag: ReturnType<typeof Gesture.Pan>;
  art: ReactElement;
};

const PagePullContext = createContext<PullFlight | undefined>(undefined);

/**
 * The scroll and the pull of the page around a part that is itself dragged up and down. That part
 * passes them to `blocksExternalGesture`, so the page keeps still under it.
 */
export function usePageGestures() {
  const pull = useContext(PagePullContext);
  return useMemo(() => (pull ? [pull.scroll, pull.drag] : []), [pull]);
}

/** A browser still reports a click on the row under the pointer when the page is let go. */
function swallowClick() {
  if (Platform.OS !== "web") return;
  const stop = (event: MouseEvent) => event.stopPropagation();
  window.addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 60);
}

/**
 * Pull to refresh with the plane, for `PullFrame` and `PulledPage`. `Screen` does this for every page
 * with `onRefresh`. Undefined with reduced motion: the page keeps the system's spinner.
 */
export function usePullFlight({ scrollY, refresh, enabled = true, from: top = 0 }: {
  scrollY: SharedValue<number>;
  /** Resolves once the new data is on the page. */
  refresh?: () => unknown;
  enabled?: boolean;
  /** Pulls count from this far down the page, e.g. below a map that is dragged itself. */
  from?: number;
}): PullFlight | undefined {
  const { reduceMotion, motionReady } = useAccessibilityPreferences();
  /** Read when a finger lands, so the gestures stay the same objects while the page changes. */
  const open = useSharedValue(false);
  const edge = useSharedValue(top);
  /** How far the page is down. */
  const y = useSharedValue(0);
  const finger = useSharedValue(0);
  const from = useSharedValue(0);
  const armed = useSharedValue(false);
  const busy = useSharedValue(false);
  /** Where the plane is and where its trail begins, as shares of the path. */
  const head = useSharedValue(0);
  const tail = useSharedValue(0);
  const seen = useSharedValue(1);

  const ready = enabled && !!refresh;
  useEffect(() => {
    open.set(ready);
    edge.set(top);
  }, [edge, open, ready, top]);

  const latest = useRef(refresh);
  const alive = useRef(true);
  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const wait = useCallback(async () => {
    let loaded = false;
    const done = Promise.resolve()
      .then(() => latest.current?.())
      .catch(() => undefined)
      .then(() => {
        loaded = true;
      });
    const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    // The plane leaves the page, then comes round again for as long as the data takes.
    head.set(withTiming(1, { duration: EXIT_MS, easing: Easing.in(Easing.quad), ...NEVER }));
    tail.set(withDelay(EXIT_MS * 0.2, withTiming(1, { duration: EXIT_MS * 0.8, easing: Easing.linear, ...NEVER })));
    await pause(EXIT_MS);
    while (!loaded && alive.current) {
      head.set(0);
      tail.set(0);
      head.set(withTiming(1, { duration: LOOP_MS, easing: Easing.inOut(Easing.quad), ...NEVER }));
      tail.set(withDelay(LOOP_MS * 0.4, withTiming(1, { duration: LOOP_MS * 0.6, easing: Easing.linear, ...NEVER })));
      await Promise.race([done, pause(LOOP_MS)]);
    }
    seen.set(withTiming(0, { duration: 140, ...NEVER }));
    y.set(withSpring(0, { ...PULL_SPRING, ...NEVER }));
    busy.set(false);
  }, [busy, head, seen, tail, y]);

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const { scroll, drag } = useMemo(() => {
    const native = Gesture.Native();
    const pan = Gesture.Pan()
      .maxPointers(1)
      .activeOffsetY(10)
      .failOffsetX([-16, 16])
      .simultaneousWithExternalGesture(native)
      .onBegin((event) => {
        // Only from the top of the page; further down the same movement scrolls it.
        armed.set(open.get() && event.y >= edge.get() && scrollY.get() <= 1 && !busy.get());
      })
      .onStart((event) => {
        if (!armed.get()) return;
        from.set(event.translationY);
        finger.set(0);
        tail.set(0);
        seen.set(1);
      })
      .onUpdate((event) => {
        if (!armed.get()) return;
        finger.set(Math.max(0, event.translationY - from.get()));
        y.set(pulledTo(finger.get()));
        head.set(pulledShare(finger.get()));
      })
      .onEnd((_event, success) => {
        if (!armed.get()) return;
        armed.set(false);
        scheduleOnRN(swallowClick);
        if (success && finger.get() > PULL_ENOUGH) {
          busy.set(true);
          y.set(withTiming(PULL_ROOM, { duration: 260, easing: Easing.out(Easing.cubic), ...NEVER }));
          scheduleOnRN(wait);
          return;
        }
        head.set(withTiming(0, { duration: 240, ...NEVER }));
        y.set(withSpring(0, { ...PULL_SPRING, ...NEVER }));
      });
    return { scroll: native, drag: pan };
  }, [armed, busy, edge, finger, from, head, open, scrollY, seen, tail, wait, y]);
  /* eslint-enable react-hooks/refs */

  const art = useMemo(() => <PullArt y={y} head={head} tail={tail} seen={seen} />, [head, seen, tail, y]);
  const pull = useMemo(() => ({ y, scrollY, scroll, drag, art }), [art, drag, scroll, scrollY, y]);
  // Until the preference is known the pull stays: a page must not be mounted twice as it opens.
  return motionReady && reduceMotion ? undefined : pull;
}

/** Around the scroll view of a page: the picture behind it and the pull on it. */
export function PullFrame({ pull, children }: { pull: PullFlight; children: ReactElement }) {
  return (
    <PagePullContext.Provider value={pull}>
      {pull.art}
      <GestureDetector gesture={pull.drag} touchAction="pan-y">
        <Animated.View collapsable={false} style={{ flex: 1 }}>
          <GestureDetector gesture={pull.scroll} touchAction="pan-y">
            {children}
          </GestureDetector>
        </Animated.View>
      </GestureDetector>
    </PagePullContext.Provider>
  );
}

/** Around everything inside that scroll view: the part that comes down. */
export function PulledPage({ pull, children }: PropsWithChildren<{ pull: PullFlight }>) {
  const { y, scrollY } = pull;
  const { top } = useSafeAreaInsets();
  const down = useAnimatedStyle(() => ({
    // iOS lets the top of the page bounce by itself: take that part off.
    transform: [{ translateY: Math.max(0, y.get()) + Math.min(0, scrollY.get()) }],
  }));
  return (
    <Animated.View style={down}>
      {/* Hides the picture above the page, except under the status bar. */}
      <View style={{ position: "absolute", left: 0, right: 0, top, bottom: 0 }} className="bg-background" />
      {children}
    </Animated.View>
  );
}

/** The path and the plane, in the room above the page. */
function PullArt({ y, head, tail, seen }: { y: SharedValue<number>; head: SharedValue<number>; tail: SharedValue<number>; seen: SharedValue<number> }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const top = useSafeAreaInsets().top;
  const room = useAnimatedStyle(() => ({
    opacity: seen.get() * part(y.get(), 6, 34),
    transform: [{ translateY: Math.min(0, (y.get() - PULL_ROOM) * 0.5) }],
  }));
  const plane = useAnimatedStyle(() => {
    const at = pullPlane(head.get(), width);
    return { transform: [{ translateX: at.x - 24 }, { translateY: at.y - 24 }, { rotate: `${at.angle}deg` }, { scale: 0.72 }] };
  });
  const trail = useAnimatedProps(() => ({ d: pullTrail(tail.get(), head.get(), width), strokeOpacity: head.get() > 0.03 ? 1 : 0 }));
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[{ position: "absolute", left: 0, right: 0, top, height: PULL_ROOM, overflow: "hidden" }, room]}
    >
      <Svg width={width} height={PULL_ROOM}>
        <Path d={pullTrail(0, 1, width)} fill="none" stroke={colors.border} strokeWidth={3} strokeLinecap="round" strokeDasharray="1 9" />
        <AnimatedPath animatedProps={trail} fill="none" stroke={TRAIL} strokeWidth={4} strokeLinecap="round" />
      </Svg>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: 48, height: 48 }, plane]}>
        <View>
          <Svg width={48} height={48} viewBox="0 0 48 48">
            <Path d={PLANE_PATH} fill="#1ba6a8" />
          </Svg>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
