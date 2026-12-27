import { useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PulledPage, PullFrame, usePullFlight } from "@/features/shell/pull-flight";
import { useTheme } from "@/shared/theme/theme-provider";

import { ThemeReveal } from "@/shared/theme/theme-reveal";
import { ArrivalProvider, type Arrival } from "./arrival";
import { cn } from "./cn";

/**
 * A scrolling page: safe-area padding, 20px gutters, and an optional sticky footer for the main
 * call to action (WePlanify pattern). `bottomInset` reserves room for a floating tab bar.
 */
export function Screen({
  children,
  footer,
  footerMotion,
  scrollRef,
  minHeight,
  gap = 16,
  bottomInset = 0,
  scroll = true,
  scrollEnabled = true,
  refreshing,
  onRefresh,
  className,
  arrival,
  themeReveal = false,
}: {
  children: ReactNode;
  footer?: ReactNode;
  /** For a page whose footer comes and goes while it is open. */
  footerMotion?: Pick<ComponentProps<typeof Animated.View>, "entering" | "exiting">;
  scrollRef?: Ref<Animated.ScrollView>;
  /** Keeps the page this tall, so it does not jump when it gets shorter while scrolled down. */
  minHeight?: number;
  gap?: number;
  bottomInset?: number;
  scroll?: boolean;
  /** Pause scrolling, e.g. while a card is being dragged. */
  scrollEnabled?: boolean;
  /**
   * Pull to refresh with the plane. Return the promise of the reload: the plane flies until it
   * resolves. Undefined pauses it, e.g. while the page is edited.
   */
  onRefresh?: () => unknown;
  /** The same for the system's spinner, which takes the plane's place with reduced motion. */
  refreshing?: boolean;
  className?: string;
  /** From `useTabArrival`: the blocks in `FlyIn` follow one another in after a tab change. */
  arrival?: Arrival;
  /** For the page where the theme is chosen: night spreads over it from the button. */
  themeReveal?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const ownScrollY = useSharedValue(0);
  const scrollY = arrival?.scrollY ?? ownScrollY;
  const follow = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  // Once a page can be pulled it stays built that way: taking the frame off would mount it again.
  const [pulls, setPulls] = useState(!!onRefresh);
  if (onRefresh && !pulls) setPulls(true);
  const flight = usePullFlight({ scrollY, refresh: onRefresh, enabled: scrollEnabled });
  const pull = pulls ? flight : undefined;
  const bottom = (footer ? 120 : 32) + bottomInset + insets.bottom;
  const body = (
    <View style={{ gap, paddingTop: insets.top + 12, paddingBottom: bottom, minHeight: themeReveal || pull ? Math.max(height, minHeight ?? 0) : minHeight }} className={cn("px-5", className)}>
      {children}
    </View>
  );
  const still = themeReveal ? <ThemeReveal page>{body}</ThemeReveal> : body;
  const page = pull ? <PulledPage pull={pull}>{still}</PulledPage> : still;
  const scroller = (
    <Animated.ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={scrollEnabled}
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      overScrollMode={pull ? "never" : undefined}
      onScroll={arrival || pull ? follow : undefined}
      refreshControl={onRefresh && !pull ? <RefreshControl refreshing={!!refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
    >
      {arrival ? <ArrivalProvider value={arrival}>{page}</ArrivalProvider> : page}
    </Animated.ScrollView>
  );
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 bg-background">
      {!scroll ? (
        body
      ) : pull ? (
        <PullFrame pull={pull}>{scroller}</PullFrame>
      ) : (
        scroller
      )}
      {footer && (
        <Animated.View {...footerMotion} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <View style={{ paddingBottom: insets.bottom + 16 }} className="gap-2.5 border-t border-border bg-background px-5 pt-4">
            {footer}
          </View>
        </Animated.View>
      )}
    </KeyboardAvoidingView>
  );
}
