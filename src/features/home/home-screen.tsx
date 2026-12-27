import { router, type Href } from "expo-router";
import { ChevronRight, Compass as CompassLine, Plus } from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";

import { useSession } from "@/features/auth/session/session-provider";
import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { TripCover } from "@/features/trips/components/trip-cover";
import { countdown, greeting, shortRange, tripsAhead } from "@/features/trips/model/trip-display";
import type { Trip } from "@/features/trips/types";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar, BrandIcon, Button, EmptyState, FlyIn, ResourceState, Screen, useTabArrival, type BrandIconName } from "@/shared/ui";
import { Bell } from "@/shared/ui/brand-lucide";
import { Press } from "@/shared/ui/press";
import { TripDeck } from "./trip-deck";

/** Cards in the pile; the trips after them are one tap away in "Chuyến đi". */
const PILE = 5;

const SHORTCUTS = [
  { label: "Lịch trình", icon: "plan", pathname: "/trip/[id]/itinerary" },
  { label: "Quỹ chung", icon: "fund", pathname: "/trip/[id]/fund" },
  { label: "Hành lý", icon: "packing", pathname: "/trip/[id]/packing" },
  { label: "Cả nhóm", icon: "crew", pathname: "/trip/[id]/members" },
] as const satisfies readonly { label: string; icon: BrandIconName; pathname: string }[];

function leftLabel(trip: Trip) {
  const left = countdown(trip);
  if (left.kind === "ongoing") return "Đang đi";
  if (left.kind === "done") return "";
  return left.days === 0 ? "Hôm nay" : left.days === 1 ? "Ngày mai" : `${left.days} ngày`;
}

/** One trip of the pile; a tap brings its card to the top. */
function TripLine({ trip, selected, onPress }: { trip: Trip; selected: boolean; onPress: () => void }) {
  const left = leftLabel(trip);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[trip.name, shortRange(trip), left].filter(Boolean).join(", ")}
      accessibilityState={{ selected }}
      accessibilityHint="Đưa thẻ của chuyến này lên trên"
      onPress={onPress}
      className="min-h-[58px] flex-row items-center gap-3 py-1.5 active:opacity-70"
    >
      <TripCover trip={trip} style={{ width: 46, height: 46, borderRadius: 15 }} />
      <View className="flex-1">
        <Text numberOfLines={1} className="font-sans-bold text-[15px] leading-[21px] text-ink">
          {trip.name}
        </Text>
        <Text className="font-sans text-[13px] leading-[18px] text-muted-foreground">{shortRange(trip)}</Text>
      </View>
      <Text className={`font-sans-semibold text-[14px] ${trip.lifecycle === "ONGOING" ? "text-primary-soft-foreground" : "text-muted-foreground"}`}>{left}</Text>
    </Pressable>
  );
}

/**
 * The trips of the pile by name. The light behind the one on top slides along with a swipe, so the
 * list tells where the pile is, and turns it without a swipe.
 */
function TripLines({ trips, front, at, onFront }: { trips: Trip[]; front: number; at: SharedValue<number>; onFront: (index: number) => void }) {
  const { colors } = useTheme();
  const row = useSharedValue(58);
  const last = trips.length - 1;
  const light = useAnimatedStyle(() => ({
    height: row.get(),
    transform: [{ translateY: Math.max(0, Math.min(last, at.get())) * row.get() }],
  }));
  return (
    <View className="-mx-2.5 px-2.5">
      <Animated.View pointerEvents="none" style={[styles.light, { backgroundColor: colors.primarySoft }, light]} />
      {trips.map((trip, index) => (
        <View
          key={trip.id}
          onLayout={(event) => {
            if (event.nativeEvent.layout.height > 0) row.set(event.nativeEvent.layout.height);
          }}
        >
          <TripLine trip={trip} selected={index === front} onPress={() => onFront(index)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ light: { position: "absolute", left: 0, right: 0, top: 0, borderRadius: 20 } });

/** The pile, the ways into the trip on top of it, and the trips below it. */
function Ahead({ trips, onLeave }: { trips: Trip[]; onLeave: () => void }) {
  const { colors } = useTheme();
  const [front, setFront] = useState(0);
  const at = useSharedValue(0);
  const pile = trips.slice(0, PILE);
  const { id, name } = pile[front];
  const go = (href: Href) => {
    onLeave();
    router.push(href);
  };
  return (
    <>
      <FlyIn late>
        <TripDeck trips={pile} front={front} at={at} onFront={setFront} onLeave={onLeave} />
      </FlyIn>
      <FlyIn late>
        <View className="flex-row">
          {SHORTCUTS.map(({ label, icon, pathname }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${name}`}
              onPress={() => go({ pathname, params: { id } })}
              className="flex-1 items-center gap-1.5 active:opacity-70"
            >
              <View className="h-[52px] w-[52px] items-center justify-center rounded-[18px] bg-surface-muted">
                <BrandIcon name={icon} size={26} />
              </View>
              <Text numberOfLines={1} className="font-sans-semibold text-[13px] leading-[18px] text-ink">
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </FlyIn>
      <FlyIn late>
        <View className="h-11 flex-row items-center justify-between">
          <Text accessibilityRole="header" className="font-sans-extrabold text-[18px] tracking-[-0.3px] text-ink">
            {pile.length > 1 ? "Chuyến đi của bạn" : "Các chuyến khác"}
          </Text>
          <Pressable accessibilityRole="link" onPress={() => go("/calendar")} className="h-11 flex-row items-center gap-0.5 active:opacity-70">
            <Text className="font-sans-semibold text-[14px] text-primary-soft-foreground">Xem lịch</Text>
            <ChevronRight size={18} color={colors.primarySoftForeground} />
          </Pressable>
        </View>
        {pile.length > 1 ? (
          <TripLines trips={pile} front={front} at={at} onFront={setFront} />
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => go("/create-trip")}
            className="min-h-[58px] flex-row items-center gap-3 py-1.5 active:opacity-70"
          >
            <View className="h-[46px] w-[46px] items-center justify-center rounded-[15px] bg-primary-soft">
              <Plus size={21} color={colors.primarySoftForeground} />
            </View>
            <View className="flex-1">
              <Text className="font-sans-bold text-[15px] leading-[21px] text-ink">Lên chuyến tiếp theo</Text>
              <Text className="font-sans text-[13px] leading-[18px] text-muted-foreground">Chưa có chuyến nào sau chuyến này</Text>
            </View>
          </Pressable>
        )}
        {trips.length > PILE && (
          <Button label="Xem tất cả chuyến đi" variant="secondary" size="md" block onPress={() => router.navigate("/(tabs)/trips")} />
        )}
      </FlyIn>
    </>
  );
}

function Welcome() {
  return (
    <EmptyState scene="trips" title="Hành trình đẹp đang chờ" body="Chọn một điểm đến, rủ những người bạn và cùng Wolfari lên kế hoạch.">
      <Button label="Tạo chuyến đi" icon={Plus} onPress={() => router.push("/create-trip")} />
      <Button label="Xem chuyến đi mẫu" variant="secondary" icon={CompassLine} onPress={() => router.push("/demo-trip")} />
    </EmptyState>
  );
}

export default function HomeScreen() {
  const api = useApi();
  const { colors } = useTheme();
  const { profile } = useSession();
  // Set before a page opens over this one: on the way back the pile is still there, on the same card.
  const stay = useRef(false);
  const trips = useResource(useCallback((signal: AbortSignal) => api.trips.list(undefined, undefined, signal), [api]), true, stay);
  const unread = useResource(
    useCallback(async (signal: AbortSignal) => {
      const page = await api.notifications.list({ unread: true, limit: 50, signal });
      return page.items.filter((item) => item.status !== "CANCELLED" && !item.read_at).length;
    }, [api]),
  );
  const ahead = tripsAhead(trips.data?.items ?? []);
  const name = profile?.full_name ?? "";
  const unreadCount = unread.data ?? 0;
  const arrival = useTabArrival(0, !!trips.data);

  return (
    <Screen
      gap={16}
      bottomInset={TAB_BAR_SPACE}
      arrival={arrival}
      refreshing={trips.loading && !!trips.data}
      onRefresh={() => Promise.all([trips.reload(), unread.reload()])}
    >
      <FlyIn>
        <View className="flex-row items-center gap-2.5">
          <View className="flex-1 gap-0.5">
            <Text className="font-sans text-[13px] text-muted-foreground">{greeting()},</Text>
            <Text accessibilityRole="header" numberOfLines={1} className="font-sans-extrabold text-[22px] tracking-[-0.4px] text-ink">
              {name.trim().split(/\s+/).slice(-2).join(" ") || "bạn"}
            </Text>
          </View>
          <Press
            accessibilityRole="button"
            accessibilityLabel={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : "Thông báo"}
            onPress={() => router.navigate("/(tabs)/notifications")}
            face="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface"
          >
            <Bell size={19} color={colors.ink} />
            {unreadCount > 0 && <View className="absolute right-2.5 top-[9px] h-2 w-2 rounded-full border-2 border-surface bg-primary" />}
          </Press>
          <Pressable accessibilityRole="button" accessibilityLabel="Tài khoản" onPress={() => router.navigate("/(tabs)/profile")}>
            <Avatar name={name || "?"} size={40} />
          </Pressable>
        </View>
      </FlyIn>

      <ResourceState loading={trips.loading} error={trips.error} hasData={!!trips.data} onRetry={() => void trips.reload()} />

      {trips.data && !ahead.length && (
        <FlyIn late>
          <Welcome />
        </FlyIn>
      )}

      {ahead.length > 0 && (
        <Ahead
          key={ahead.map((trip) => trip.id).join()}
          trips={ahead}
          onLeave={() => {
            stay.current = true;
          }}
        />
      )}
    </Screen>
  );
}
