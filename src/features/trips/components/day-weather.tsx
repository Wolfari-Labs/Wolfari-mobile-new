import { Snowflake, Sun, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import Animated, { Easing, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { CalendarClock, Cloud, CloudRain } from "@/shared/ui/brand-lucide";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import type { createTripsApi } from "../api/trips.api";
import { dayPoint, sourceLine, weatherMood, weatherSummary } from "../model/suggestions";
import type { Plan, Trip } from "../types";

type Api = { trips: ReturnType<typeof createTripsApi> };

export const WEATHER_MOODS: Record<"rain" | "sun" | "cool" | "mild", { icon: LucideIcon; hint: string }> = {
  rain: { icon: CloudRain, hint: "Nhớ mang ô hoặc áo mưa." },
  sun: { icon: Sun, hint: "Nắng gắt, nhớ kem chống nắng." },
  cool: { icon: Snowflake, hint: "Trời se lạnh, mang thêm áo ấm." },
  mild: { icon: Cloud, hint: "Thời tiết dễ chịu." },
};

/** The picture of the sky turns into place each time another day is shown. */
function TurnIn({ children }: { children: ReactNode }) {
  const { reduceMotion } = useAccessibilityPreferences();
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.set(reduceMotion ? 1 : withTiming(1, { duration: 360, easing: Easing.out(Easing.back(1.6)), reduceMotion: ReduceMotion.Never }));
  }, [clock, reduceMotion]);
  const style = useAnimatedStyle(() => {
    const p = clock.get();
    return { opacity: Math.min(1, p * 2), transform: [{ rotate: `${interpolate(p, [0, 1], [-70, 0])}deg` }, { scale: interpolate(p, [0, 1], [0.5, 1]) }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** FR-TI01: one forecast strip for the selected itinerary day; quiet when there is nothing to show. */
export function DayWeather({ api, trip, plan, day }: { api: Api; trip: Trip; plan: Plan; day: string }) {
  const { colors } = useTheme();
  const point = dayPoint(plan, day, trip.timezone);
  const key = point ? `${point.latitude},${point.longitude},${day}` : "";
  const weather = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        if (!point) return null;
        return api.trips.weather(point, day, signal);
      },
      // The key carries the point and day; the object identity of `point` changes every render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [api, key],
    ),
  );
  if (!point) return null;
  // One height for every state, so the day below does not jump while the forecast loads.
  const box = "min-h-[56px] flex-row items-center gap-2.5 rounded-lg bg-surface-muted px-3.5 py-2.5";
  if (weather.loading && !weather.data)
    return (
      <View accessibilityLabel="Đang tải thời tiết" className={box}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text className="flex-1 font-sans text-[13px] text-muted-foreground">Đang xem thời tiết…</Text>
      </View>
    );
  if (weather.error)
    return (
      <View className={box}>
        <Cloud size={20} color={colors.mutedForeground} />
        <Text className="flex-1 font-sans text-[13px] text-muted-foreground">Chưa lấy được thời tiết lúc này.</Text>
      </View>
    );
  const result = weather.data;
  if (!result) return null;
  if (!result.data)
    return (
      <View className={box}>
        <CalendarClock size={20} color={colors.mutedForeground} />
        <Text className="flex-1 font-sans text-[13px] leading-[18px] text-muted-foreground">Dự báo có trước tối đa 16 ngày. Quay lại gần ngày đi nhé.</Text>
      </View>
    );
  const mood = WEATHER_MOODS[weatherMood(result.data)];
  const Glyph = mood.icon;
  const source = sourceLine(result.meta, trip.timezone);
  return (
    <View accessible accessibilityLabel={`Thời tiết: ${weatherSummary(result.data)}. ${mood.hint} Nguồn ${source}`} className={box}>
      <TurnIn key={day}>
        <Glyph size={20} color={colors.mutedForeground} />
      </TurnIn>
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-bold text-[13px] text-foreground">{weatherSummary(result.data)}</Text>
        <Text className="font-sans text-[12px] text-muted-foreground">
          {mood.hint} · {source}
        </Text>
      </View>
    </View>
  );
}
