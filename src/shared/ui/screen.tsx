import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedScrollHandler } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  gap?: number;
  bottomInset?: number;
  scroll?: boolean;
  /** Pause scrolling, e.g. while a card is being dragged. */
  scrollEnabled?: boolean;
  /** Pull to refresh: shown while a reload over existing data is running. */
  refreshing?: boolean;
  onRefresh?: () => void;
  className?: string;
  /** From `useTabArrival`: the blocks in `FlyIn` follow one another in after a tab change. */
  arrival?: Arrival;
  /** For the page where the theme is chosen: night spreads over it from the button. */
  themeReveal?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const scrollY = arrival?.scrollY;
  const follow = useAnimatedScrollHandler((event) => {
    scrollY?.set(event.contentOffset.y);
  });
  const bottom = (footer ? 120 : 32) + bottomInset + insets.bottom;
  const body = (
    <View style={{ gap, paddingTop: insets.top + 12, paddingBottom: bottom, minHeight: themeReveal ? height : undefined }} className={cn("px-5", className)}>
      {children}
    </View>
  );
  const page = themeReveal ? <ThemeReveal page>{body}</ThemeReveal> : body;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 bg-background">
      {scroll ? (
        <Animated.ScrollView
          keyboardShouldPersistTaps="handled"
          scrollEnabled={scrollEnabled}
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={arrival ? follow : undefined}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
        >
          {arrival ? <ArrivalProvider value={arrival}>{page}</ArrivalProvider> : page}
        </Animated.ScrollView>
      ) : (
        body
      )}
      {footer && (
        <View style={{ paddingBottom: insets.bottom + 16 }} className="absolute bottom-0 left-0 right-0 gap-2.5 border-t border-border bg-background px-5 pt-4">
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
