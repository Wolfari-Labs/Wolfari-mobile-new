import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { Backpack, Bell, CalendarDays, Compass, Plus, Route, Users, Wallet, type LucideIcon } from "lucide-react-native";
import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/auth/session/session-provider";
import { openTrip } from "@/features/trips/components/trip-card";
import { TripCover } from "@/features/trips/components/trip-cover";
import { budgetTotal, countdown, countdownLabel, coverPhoto, currentTrip, destinationOf, greeting, moneyShort, shortRange, statusLook, ticketDates, tripSpan } from "@/features/trips/model/trip-display";
import type { Trip } from "@/features/trips/types";
import { TAB_BAR_SPACE } from "@/features/shell/tab-bar";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar, Button, Hand, ResourceState, Screen, Wolfi, photos } from "@/shared/ui";

const INK = "#0f3a45";

function GlassButton({ icon: Glyph, label, href }: { icon: LucideIcon; label: string; href: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(href)}
      className="h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/30 active:opacity-70"
    >
      <Glyph size={18} color="#fff" />
    </Pressable>
  );
}

function Cell({ label, value, unit, note, border }: { label: string; value: string; unit?: string; note: string; border: string }) {
  return (
    <View className={`w-1/2 gap-1.5 p-3 ${border}`} style={{ borderStyle: "dashed", borderColor: "rgba(15,58,69,0.15)" }}>
      <Text style={{ color: "rgba(15,58,69,0.6)" }} className="font-sans-extrabold text-[10px] uppercase tracking-[1.6px]">
        {label}
      </Text>
      <View className="flex-row items-baseline gap-1.5">
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: INK }} className="font-sans-extrabold text-[26px] leading-[30px] tracking-[-0.8px]">
          {value}
        </Text>
        {unit && <Text style={{ color: INK }} className="font-sans-bold text-[13px]">{unit}</Text>}
      </View>
      <Text numberOfLines={1} style={{ color: INK }} className="font-sans-semibold text-[12px]">
        {note}
      </Text>
    </View>
  );
}

/** Web-new TripSpotlight: full-bleed cover, quick links, and a ticket with the key facts. */
function Spotlight({ trip }: { trip: Trip }) {
  const look = statusLook[trip.lifecycle];
  const left = countdown(trip);
  const dates = ticketDates(trip);
  const destination = destinationOf(trip);
  const id = trip.id;
  return (
    <View accessibilityLabel={`${look.label}: ${trip.name}`} className="min-h-[440px] overflow-hidden rounded-spotlight" style={{ backgroundColor: INK }}>
      <TripCover trip={trip} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(0,0,0,0.35)", "rgba(0,0,0,0)", "rgba(0,0,0,0.55)"]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(12,117,96,0.22)" }]} />
      <View className="min-h-[440px] flex-1 gap-3.5 p-4">
        <View className="flex-row items-center gap-2">
          <View className="h-[30px] flex-row items-center gap-1.5 rounded-full bg-white/90 px-3">
            <View className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: trip.lifecycle === "ONGOING" ? "#e8743b" : "#0c7560" }} />
            <Text style={{ color: INK }} className="font-sans-bold text-[12px]">
              {look.label}
            </Text>
          </View>
          <View className="flex-1" />
          <GlassButton icon={Route} label="Lịch trình" href={{ pathname: "/trip/[id]/itinerary", params: { id } }} />
          <GlassButton icon={Users} label="Bạn đồng hành" href={{ pathname: "/trip/[id]/members", params: { id } }} />
          <GlassButton icon={Wallet} label="Quỹ chung" href={{ pathname: "/trip/[id]/fund", params: { id } }} />
          <GlassButton icon={Backpack} label="Hành lý" href={{ pathname: "/trip/[id]/packing", params: { id } }} />
        </View>
        <Pressable accessibilityRole="link" onPress={() => openTrip(id)} className="mt-auto">
          <Text className="font-sans-extrabold text-[36px] leading-[38px] tracking-[-1.4px] text-white">{trip.name}</Text>
        </Pressable>
        <View className="flex-row flex-wrap rounded-[22px] bg-white/85">
          <Cell label="Ngày đi" value={dates.range} note={dates.month} border="border-b border-r" />
          {left.kind === "ongoing" ? (
            <Cell label="Hôm nay là" value={`Ngày ${left.day}`} note={`trên ${left.total} ngày`} border="border-b" />
          ) : left.kind === "upcoming" && left.days > 0 ? (
            <Cell label="Khởi hành sau" value={String(left.days)} unit="ngày" note={shortRange(trip)} border="border-b" />
          ) : (
            <Cell label="Khởi hành" value="Hôm nay" note={shortRange(trip)} border="border-b" />
          )}
          <Cell label="Điểm đến" value={destination ?? "—"} note={destination ? "theo kế hoạch" : "Chưa chọn"} border="border-r" />
          <Cell label="Ngân sách" value={trip.budget_amount ? moneyShort(trip.budget_amount) : "—"} note={trip.budget_amount ? "dự kiến" : "Chưa đặt"} border="" />
        </View>
      </View>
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
    <View className="items-center gap-3.5 rounded-xl border-2 border-dashed border-border px-6 py-8">
      <Wolfi pose="map" size={140} />
      <Hand size={22} rotate={-3}>
        đi đâu tiếp đây?
      </Hand>
      <Text accessibilityRole="header" className="text-center font-sans-extrabold text-[20px] tracking-[-0.4px] text-ink">
        Hành trình đẹp đang chờ
      </Text>
      <Text className="max-w-[290px] text-center font-sans text-[15px] leading-[22px] text-muted-foreground">
        Chọn một điểm đến, rủ những người bạn và cùng Wolfari lên kế hoạch.
      </Text>
      <View className="mt-1 gap-2.5 self-stretch">
        <Button label="Tạo chuyến đi" icon={Plus} onPress={() => router.push("/create-trip")} />
        <Button label="Xem chuyến đi mẫu" variant="secondary" icon={Compass} onPress={() => router.push("/demo-trip")} />
      </View>
    </View>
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

  return (
    <Screen
      gap={16}
      bottomInset={TAB_BAR_SPACE}
      refreshing={trips.loading && !!trips.data}
      onRefresh={() => {
        void trips.reload();
        void unread.reload();
      }}
    >
      <View className="flex-row items-center gap-2.5">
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
      </View>

      <ResourceState loading={trips.loading} error={trips.error} hasData={!!trips.data} onRetry={() => void trips.reload()} />

      {trips.data && !current && <Welcome />}

      {current && <Spotlight trip={current} />}

      {trips.data && items.length > 0 && (
        <>
          <View className="gap-2.5 rounded-card p-5" style={{ backgroundColor: colors.primary }}>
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

          <View className="flex-row gap-3">
            <StatCard label="Tổng chuyến đi" value={`${items.length}${more}`} note={`${done.length} chuyến đã đi xong`} />
            <StatCard label="Ngày đã đi" value={String(daysTravelled)} note={done.length ? `trong ${done.length} chuyến đã xong` : "chưa có chuyến nào xong"} />
          </View>

          {budget !== undefined && (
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
          )}

          {ahead.length > 0 && (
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
          )}
        </>
      )}
    </Screen>
  );
}
