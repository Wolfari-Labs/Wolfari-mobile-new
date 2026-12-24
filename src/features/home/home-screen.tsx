import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { Bell, CalendarDays, Compass, Wallet } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { openTrip } from "@/features/trips/components/trip-card";
import { TripCover } from "@/features/trips/components/trip-cover";
import { budgetTotal, countdown, countdownLabel, coverPhoto, currentTrip, greeting, moneyShort, shortRange, tripSpan } from "@/features/trips/model/trip-display";
import type { Trip } from "@/features/trips/types";
import { part } from "@/features/shell/model/page-flight";
import { PLANE_PATH } from "@/features/shell/plane-path";
import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { useApi } from "@/shared/api/use-api";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar, Button, EmptyState, FlyIn, ResourceState, Screen, photos, useTabArrival } from "@/shared/ui";
import { ROUTE, routePose } from "./hero-motion";
import { Spotlight } from "./spotlight";

/** The dotted route of the green card; its plane flies along as the page scrolls. */
function RoutePlane({ scrollY, motion, color }: { scrollY: SharedValue<number>; motion: boolean; color: string }) {
  const plane = useAnimatedStyle(() => {
    const { x, y, angle } = routePose(motion ? scrollY.get() : 1000);
    return { transform: [{ translateX: x - 23 }, { translateY: y - 23 }, { rotate: `${angle}deg` }] };
  });
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", right: 0, top: 0, width: 350, height: 150 }}>
      <Svg width={350} height={150}>
        <Path d={ROUTE} fill="none" stroke="#f7b52c" strokeWidth={4} strokeLinecap="round" strokeDasharray="1 11" />
      </Svg>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: 46, height: 46 }, plane]}>
        <Svg width={46} height={46} viewBox="0 0 48 48">
          <Path d={PLANE_PATH} fill={color} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function StatCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <View className="flex-1 gap-1.5 rounded-card border border-border bg-surface p-4">
      <Text className="font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">{label}</Text>
      <Text className="font-sans-extrabold text-[36px] leading-[38px] tracking-[-1px] text-ink">{value}</Text>
      <Text className="font-sans text-[12px] text-muted-foreground">{note}</Text>
    </View>
  );
}

/** Upcoming trip strip: photo under a teal wash, name, dates and the countdown. */
function Strip({ trip }: { trip: Trip }) {
  const left = countdownLabel(countdown(trip));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[trip.name, shortRange(trip), left].filter(Boolean).join(", ")}
      onPress={() => openTrip(trip.id)}
      className="h-16 flex-row items-center gap-2.5 overflow-hidden rounded-lg px-3.5 active:opacity-90"
    >
      <TripCover trip={trip} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(9,94,77,0.92)", "rgba(12,117,96,0.35)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <View className="flex-1">
        <Text numberOfLines={1} className="font-sans-extrabold text-[15px] text-white">
          {trip.name}
        </Text>
        <Text className="font-sans text-[12px] text-white/90">{shortRange(trip)}</Text>
      </View>
      {left && (
        <View className="h-6 justify-center rounded-full bg-white/90 px-2.5">
          <Text className="font-sans-bold text-[12px]" style={{ color: "#0a5a4a" }}>
            {left}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function Welcome() {
  return (
    <EmptyState scene="trips" title="Hành trình đẹp đang chờ" body="Chọn một điểm đến, rủ những người bạn và cùng Wolfari lên kế hoạch.">
      <Button label="Tạo chuyến đi" icon={Plus} onPress={() => router.push("/create-trip")} />
      <Button label="Xem chuyến đi mẫu" variant="secondary" icon={Compass} onPress={() => router.push("/demo-trip")} />
    </EmptyState>
  );
}

export default function HomeScreen() {
  const api = useApi();
  const { colors } = useTheme();
  const { profile } = useSession();
  const trips = useResource(useCallback((signal: AbortSignal) => api.trips.list(undefined, undefined, signal), [api]));
  const unread = useResource(
    useCallback(async (signal: AbortSignal) => {
      const page = await api.notifications.list({ unread: true, limit: 50, signal });
      return page.items.filter((item) => item.status !== "CANCELLED" && !item.read_at).length;
    }, [api]),
  );
  const items = trips.data?.items ?? [];
  const more = trips.data?.next_cursor ? "+" : "";
  const current = currentTrip(items);
  const ahead = items
    .filter((trip) => trip.lifecycle === "UPCOMING" || trip.lifecycle === "ONGOING")
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
  const done = items.filter((trip) => trip.lifecycle === "COMPLETED");
  const daysTravelled = done.reduce((sum, trip) => sum + tripSpan(trip).days, 0);
  const budget = budgetTotal(ahead);
  const name = profile?.full_name ?? "";
  const unreadCount = unread.data ?? 0;
  const arrival = useTabArrival(0, !!trips.data);
  const { scrollY } = arrival;
  const motion = !useAccessibilityPreferences().reduceMotion;
  const spotlightTop = useSharedValue(0);
  const hello = useAnimatedStyle(() => ({ opacity: motion ? 1 - part(scrollY.get(), 8, 50) : 1 }));

  return (
    <Screen
      gap={16}
      bottomInset={TAB_BAR_SPACE}
      arrival={arrival}
      refreshing={trips.loading && !!trips.data}
      onRefresh={() => {
        void trips.reload();
        void unread.reload();
      }}
    >
      <FlyIn>
        <Animated.View style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, hello]}>
          <View className="flex-1 gap-0.5">
            <Text className="font-sans text-[13px] text-muted-foreground">{greeting()},</Text>
            <Text accessibilityRole="header" numberOfLines={1} className="font-sans-extrabold text-[22px] tracking-[-0.4px] text-ink">
              {name.trim().split(/\s+/).slice(-2).join(" ") || "bạn"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : "Thông báo"}
            onPress={() => router.navigate("/(tabs)/notifications")}
            className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface active:opacity-70"
          >
            <Bell size={19} color={colors.ink} />
            {unreadCount > 0 && <View className="absolute right-2.5 top-[9px] h-2 w-2 rounded-full border-2 border-surface bg-primary" />}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Tài khoản" onPress={() => router.navigate("/(tabs)/profile")}>
            <Avatar name={name || "?"} size={40} />
          </Pressable>
        </Animated.View>
      </FlyIn>

      <ResourceState loading={trips.loading} error={trips.error} hasData={!!trips.data} onRetry={() => void trips.reload()} />

      {trips.data && !current && (
        <FlyIn late>
          <Welcome />
        </FlyIn>
      )}

      {current && (
        <FlyIn late raised place={spotlightTop}>
          <Spotlight trip={current} scrollY={scrollY} place={spotlightTop} motion={motion} />
        </FlyIn>
      )}

      {trips.data && items.length > 0 && (
        <>
          <FlyIn late rise={motion}>
            <View className="gap-2.5 overflow-hidden rounded-card p-5" style={{ backgroundColor: colors.primary }}>
              {ahead.length > 0 && <RoutePlane scrollY={scrollY} motion={motion} color={colors.primaryForeground} />}
              <Text style={{ color: colors.primaryForeground, opacity: 0.85 }} className="font-sans-extrabold text-[11px] uppercase tracking-[1.3px]">
                Hành trình · Đang chờ bạn
              </Text>
              <View className="flex-row items-baseline gap-2">
                <Text style={{ color: colors.primaryForeground }} className="font-sans-extrabold text-[52px] leading-[54px] tracking-[-2px]">
                  {ahead.length}
                  {more}
                </Text>
                <Text style={{ color: colors.primaryForeground, opacity: 0.9 }} className="font-sans-semibold text-[14px]">
                  trên {items.length}
                  {more} chuyến
                </Text>
              </View>
              {ahead.length > 0 && (
                <View className="flex-row">
                  {ahead.slice(0, 4).map((trip, index) => (
                    <Image
                      key={trip.id}
                      source={photos[coverPhoto(trip)]}
                      accessible={false}
                      style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.primary, marginLeft: index ? -9 : 0 }}
                    />
                  ))}
                </View>
              )}
            </View>
          </FlyIn>

          <FlyIn late rise={motion}>
            <View className="flex-row gap-3">
              <StatCard label="Tổng chuyến đi" value={`${items.length}${more}`} note={`${done.length} chuyến đã đi xong`} />
              <StatCard label="Ngày đã đi" value={String(daysTravelled)} note={done.length ? `trong ${done.length} chuyến đã xong` : "chưa có chuyến nào xong"} />
            </View>
          </FlyIn>

          {budget !== undefined && (
            <FlyIn late rise={motion}>
              <View className="flex-row items-center gap-4 rounded-card border border-border bg-surface p-4">
                <View className="h-14 w-14 items-center justify-center rounded-full bg-sun-soft">
                  <Wallet size={24} color={colors.sunSoftForeground} />
                </View>
                <View className="flex-1 gap-1">
                  <Text className="font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">Ngân sách dự kiến</Text>
                  <Text className="font-sans-extrabold text-[24px] tracking-[-0.7px] text-ink">{moneyShort(budget)} ₫</Text>
                  <Text className="font-sans text-[12px] text-muted-foreground">Cho {ahead.length} chuyến sắp tới</Text>
                </View>
              </View>
            </FlyIn>
          )}

          {ahead.length > 0 && (
            <FlyIn late rise={motion}>
              <View className="gap-3.5 rounded-[26px] border border-border bg-surface p-5">
                <View className="flex-row items-center gap-2">
                  <CalendarDays size={16} color={colors.mutedForeground} />
                  <Text accessibilityRole="header" className="font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">
                    Lịch sắp tới
                  </Text>
                </View>
                {ahead.slice(0, 3).map((trip) => (
                  <Strip key={trip.id} trip={trip} />
                ))}
                <Button label="Xem lịch cả năm" variant="secondary" size="md" icon={CalendarDays} block onPress={() => router.push("/calendar")} />
              </View>
            </FlyIn>
          )}
        </>
      )}
    </Screen>
  );
}
