import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { clamp, part } from "@/features/shell/model/page-flight";
import { useTheme } from "@/shared/theme/theme-provider";
import { ArrivalProvider, FlyIn, useRiseArrival } from "@/shared/ui";
import { ARRIVAL_MS } from "@/shared/ui/arrival-motion";
import { CLOSE_SPRING, HEAD, letsGo, OPEN_SPRING, pageFade, photoPose } from "../model/photo-flight";
import { usePlaceSelection, type PhotoFlight } from "./place-selection";

/** Longest wait for the photo to be drawn over its row before it takes off. */
const DRAW_MS = 120;
/** The blocks of the page follow the photo. */
const BLOCKS_MS = 170;

/**
 * Motion of a page that a photo opened: the photo grows out of its row, and goes back there with the
 * back button or a pull down. Without `flight` the page is simply there and `close` leaves it.
 */
export function usePhotoPage(flight: PhotoFlight | undefined, leave: () => void) {
  const { width } = useWindowDimensions();
  const { away, open, pull } = usePlaceSelection();
  const [openedAt] = useState(width);
  const still = useSharedValue(1);
  const side = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const rise = useSharedValue(flight ? 0 : 1);
  const closing = useSharedValue(false);
  const state = useRef<"waiting" | "open" | "closing">(flight ? "waiting" : "open");
  const row = flight?.row;

  const takeOff = useCallback(() => {
    if (!row || state.current !== "waiting") return;
    state.current = "open";
    away.set(row);
    open.set(withSpring(1, { ...OPEN_SPRING, reduceMotion: ReduceMotion.Never }));
    rise.set(withDelay(BLOCKS_MS, withTiming(1, { duration: ARRIVAL_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never));
  }, [away, open, rise, row]);

  useEffect(() => {
    if (!row) return;
    const timer = setTimeout(takeOff, DRAW_MS);
    return () => {
      clearTimeout(timer);
      away.set("");
      open.set(0);
      pull.set(0);
    };
  }, [away, open, pull, row, takeOff]);

  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  }, [leave]);
  const landed = useCallback(() => {
    // The row shows its photo again, then the page above it goes.
    away.set("");
    requestAnimationFrame(() => requestAnimationFrame(() => latest.current()));
  }, [away]);
  useAnimatedReaction(
    () => closing.get() && open.get() < 0.004,
    (down, before) => {
      if (down && !before) scheduleOnRN(landed);
    },
  );

  const close = useCallback(() => {
    if (state.current === "closing") return;
    // After a rotation the row is no longer where the photo left it.
    if (!row || state.current === "waiting" || openedAt !== width) return latest.current();
    state.current = "closing";
    closing.set(true);
    open.set(withSpring(0, { ...CLOSE_SPRING, reduceMotion: ReduceMotion.Never }));
  }, [closing, open, openedAt, row, width]);

  useFocusEffect(
    useCallback(() => {
      if (!row) return;
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        close();
        return true;
      });
      return () => back.remove();
    }, [close, row]),
  );

  const armed = useSharedValue(false);
  const start = useSharedValue({ x: 0, y: 0 });
  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const { scroll, drag } = useMemo(() => {
    const native = Gesture.Native();
    const pan = Gesture.Pan()
      .enabled(!!row)
      .maxPointers(1)
      .activeOffsetY(10)
      .failOffsetX([-24, 24])
      .simultaneousWithExternalGesture(native)
      .onBegin(() => {
        // Only from the top of the page; further down the same movement scrolls it.
        armed.set(scrollY.get() <= 1 && open.get() > 0.9 && !closing.get());
      })
      .onStart((event) => {
        start.set({ x: event.translationX, y: event.translationY });
      })
      .onUpdate((event) => {
        if (!armed.get()) return;
        pull.set(Math.max(0, event.translationY - start.get().y));
        side.set(event.translationX - start.get().x);
      })
      .onEnd((event) => {
        if (!armed.get()) return;
        if (letsGo(pull.get(), event.velocityY)) scheduleOnRN(close);
        else {
          pull.set(withSpring(0, { ...OPEN_SPRING, reduceMotion: ReduceMotion.Never }));
          side.set(withSpring(0, { ...OPEN_SPRING, reduceMotion: ReduceMotion.Never }));
        }
      });
    return { scroll: native, drag: pan };
  }, [armed, close, closing, open, pull, row, scrollY, side, start]);
  /* eslint-enable react-hooks/refs */

  return { flight, away, t: flight ? open : still, pull, side, scrollY, rise, width, scroll, drag, takeOff, close };
}

/**
 * A page under a wide photo. `art` stands in for a missing photo; `thumb` is the small picture of the
 * list, shown until the large one has arrived over it.
 */
export function PhotoPage({ motion, photo, art, head, footer, children }: {
  motion: ReturnType<typeof usePhotoPage>;
  photo?: { thumb: string; full: string; label: string };
  art?: ReactNode;
  /** Buttons and texts over the photo. */
  head: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { flight, away, t, pull, side, scrollY, rise, width, scroll, drag, takeOff } = motion;
  const arrival = useRiseArrival(rise);
  const from = flight?.from ?? { x: 0, y: 0, width, height: HEAD };
  const flies = !!flight;
  const follow = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

  const page = useAnimatedStyle(() => ({ opacity: pageFade(t.get(), pull.get() * clamp(t.get())).page }));
  const content = useAnimatedStyle(() => {
    const near = clamp(t.get());
    return {
      opacity: pageFade(t.get(), pull.get() * near).content,
      transform: [{ translateX: side.get() * near * 0.6 }, { translateY: pull.get() * near * 0.8 }],
    };
  });
  const place = useAnimatedStyle(() => {
    const near = clamp(t.get());
    const { left, top, width: wide, height } = photoPose(t.get(), from, width, side.get() * near, pull.get() * near, scrollY.get());
    // Before it takes off, the photo of the row itself is still there.
    return { opacity: flies && !away.get() ? 0 : 1, left, top, width: wide, height };
  });
  const corner = useAnimatedStyle(() => ({ borderRadius: photoPose(t.get(), from, width, 0, pull.get() * clamp(t.get()), 0).borderRadius }));
  const lifted = useAnimatedStyle(() => ({
    opacity: Math.max(1 - part(t.get(), 0.9, 1), clamp(pull.get() / 20)),
    borderRadius: photoPose(t.get(), from, width, 0, pull.get() * clamp(t.get()), 0).borderRadius,
  }));
  const shade = useAnimatedStyle(() => ({ opacity: pageFade(t.get(), pull.get() * clamp(t.get())).shade }));

  return (
    <View className="flex-1 overflow-hidden">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, page]} />
      <GestureDetector gesture={drag} touchAction="pan-y">
        <View className="flex-1">
          <GestureDetector gesture={scroll}>
            <Animated.ScrollView
              bounces={!flies}
              overScrollMode={flies ? "never" : "auto"}
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={follow}
              contentContainerStyle={{ paddingBottom: (footer ? 120 : 32) + insets.bottom }}
            >
              <View style={{ height: HEAD, zIndex: 1 }}>
                <Animated.View style={[{ position: "absolute" }, place]}>
                  {flies && <Animated.View style={[StyleSheet.absoluteFill, { boxShadow: "0 14px 34px rgba(31,27,20,0.22)" }, lifted]} />}
                  <Animated.View style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: colors.primarySoft }, corner]}>
                    {photo ? (
                      <>
                        <Image source={{ uri: photo.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" onDisplay={takeOff} accessible={false} />
                        <Image source={{ uri: photo.full }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityLabel={photo.label} />
                      </>
                    ) : (
                      art
                    )}
                    <Animated.View style={[StyleSheet.absoluteFill, shade]}>
                      <LinearGradient colors={["rgba(0,0,0,0.25)", "rgba(0,0,0,0.05)", "rgba(0,0,0,0.78)"]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
                    </Animated.View>
                  </Animated.View>
                </Animated.View>
                <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, content]}>
                  {head}
                </Animated.View>
              </View>
              <ArrivalProvider value={arrival}>
                <Animated.View style={[{ gap: 16, paddingHorizontal: 20, paddingTop: 16 }, content]}>{children}</Animated.View>
              </ArrivalProvider>
            </Animated.ScrollView>
          </GestureDetector>
          {footer && (
            <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0 }, content]}>
              <ArrivalProvider value={arrival}>
                <FlyIn>
                  <View style={{ paddingBottom: insets.bottom + 16 }} className="gap-2.5 border-t border-border bg-background px-5 pt-4">
                    {footer}
                  </View>
                </FlyIn>
              </ArrivalProvider>
            </Animated.View>
          )}
        </View>
      </GestureDetector>
    </View>
  );
}
