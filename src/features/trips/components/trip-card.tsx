import { router } from "expo-router";
import { ArrowRight, ChevronRight } from "lucide-react-native";
import { useRef, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Box, Point } from "@/features/shell/model/page-flight";
import { usePageOpener } from "@/features/shell/page-opener";
import { useApi } from "@/shared/api/use-api";
import { CalendarDays, Clock, Users, Wallet } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { shadowCard } from "@/shared/theme/tokens";
import { Badge } from "@/shared/ui";
import { countdown, countdownLabel, moneyShort, shortRange, statusLook, tripSpan } from "../model/trip-display";
import type { Trip } from "../types";
import { primeTrip } from "../hooks/use-trip";
import { TripCoverImage, useTripCover } from "./trip-cover";

export function openTrip(id: string) {
  router.push({ pathname: "/trip/[id]", params: { id } });
}

/** Opens the trip from its card: the photo grows and the plane flies through clouds to the trip. */
export function useCardFlight(trip: Trip, { radius, plane }: { radius: number; plane: (photo: Box) => Point }) {
  const api = useApi();
  const cover = useTripCover(trip);
  const photo = useRef<ComponentRef<typeof View>>(null);
  const { openFromCard } = usePageOpener();
  const open = () =>
    photo.current?.measureInWindow((x, y, width, height) => {
      const box = { x, y, width, height };
      // The clouds hide part of the wait, so start reading now.
      primeTrip(api, trip.id);
      if (!cover.source) return openTrip(trip.id);
      openFromCard({ photo: cover.source, box, radius, plane: plane(box) }, () => openTrip(trip.id));
    });
  return { cover, photo, open };
}

function Pill({ label, icon = false }: { label: string; icon?: boolean }) {
  return (
    <View className="h-[22px] flex-row items-center gap-1 rounded-full bg-black/40 px-2">
      {icon && <Clock size={11} color="#fff" strokeWidth={2.4} />}
      <Text className="font-sans-bold text-[11px] uppercase tracking-[0.4px] text-white">{label}</Text>
    </View>
  );
}

function spoken(trip: Trip) {
  const status = statusLook[trip.lifecycle].label;
  const left = countdownLabel(countdown(trip));
  return [trip.name, status, left, shortRange(trip)].filter(Boolean).join(", ");
}

/** The plane leaves from the arrow of the card, below the photo on the right. */
const CARD_FLIGHT = { radius: 20, plane: (photo: Box) => ({ x: photo.x + photo.width - 31, y: photo.y + photo.height + 29 }) };
const ROW_FLIGHT = { radius: 12, plane: (photo: Box) => ({ x: photo.x + photo.width / 2, y: photo.y + photo.height / 2 }) };

/** Web-new TripCard: cover with status pills and the name, then three facts and an arrow. */
export function TripCard({ trip }: { trip: Trip }) {
  const { colors } = useTheme();
  const { cover, photo, open } = useCardFlight(trip, CARD_FLIGHT);
  const left = countdownLabel(countdown(trip));
  const { first, days } = tripSpan(trip);
  const [, month, day] = first.split("-").map(Number);
  const facts: [string, string][] = [
    ["Khởi hành", `${day}/${month}`],
    ["Ngày", String(days)],
    ["Ngân sách", trip.budget_amount ? moneyShort(trip.budget_amount) : "—"],
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken(trip)}
      onPress={open}
      style={shadowCard}
      className="overflow-hidden rounded-xl border border-border bg-surface active:opacity-90"
    >
      <View ref={photo} collapsable={false} className="h-[150px]">
        <TripCoverImage trip={trip} cover={cover} style={StyleSheet.absoluteFill} />
        <View className="absolute inset-0 bg-black/20" />
        <View className="absolute bottom-0 left-0 right-0 h-20 bg-black/35" />
        <View className="absolute left-3 top-3 flex-row gap-1.5">
          {left ? <Pill label={left} icon /> : <Pill label={statusLook[trip.lifecycle].label} />}
          {trip.current_membership.role === "MEMBER" && <Pill label="Được chia sẻ" />}
        </View>
        <Text numberOfLines={2} className="absolute bottom-3 left-3.5 right-3.5 font-sans-extrabold text-[21px] tracking-[-0.4px] text-white">
          {trip.name}
        </Text>
      </View>
      <View className="flex-row items-center gap-2.5 px-3.5 py-3">
        <View className="flex-1 flex-row gap-2">
          {facts.map(([key, value]) => (
            <View key={key} className="flex-1 gap-0.5">
              <Text className="font-sans-bold text-[13px] text-ink">{value}</Text>
              <Text className="font-sans-bold text-[11px] uppercase tracking-[0.2px] text-muted-foreground">{key}</Text>
            </View>
          ))}
        </View>
        <View className="h-[34px] w-[34px] items-center justify-center rounded-full bg-primary-soft">
          <ArrowRight size={16} color={colors.primary} />
        </View>
      </View>
    </Pressable>
  );
}

/** Web-new TripRow: thumbnail, name with status badge, two small facts, chevron. */
export function TripRow({ trip }: { trip: Trip }) {
  const { colors } = useTheme();
  const { cover, photo, open } = useCardFlight(trip, ROW_FLIGHT);
  const look = statusLook[trip.lifecycle];
  const now = countdown(trip);
  const meta: [typeof Clock, string][] = [
    now.kind === "ongoing" ? [Clock, `Ngày ${now.day}/${now.total}`] : [CalendarDays, shortRange(trip)],
    trip.budget_amount ? [Wallet, moneyShort(trip.budget_amount)] : [Users, trip.current_membership.role === "OWNER" ? "Bạn tạo" : "Được mời"],
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken(trip)}
      onPress={open}
      className="flex-row items-center gap-3 rounded-[18px] border border-border bg-surface p-2.5 active:opacity-90"
    >
      <View ref={photo} collapsable={false}>
        <TripCoverImage trip={trip} cover={cover} style={{ width: 52, height: 52, borderRadius: 12 }} />
      </View>
      <View className="flex-1 gap-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text numberOfLines={1} className="shrink font-sans-bold text-[14px] text-ink">
            {trip.name}
          </Text>
          <Badge label={look.label} tone={look.tone} />
        </View>
        <View className="flex-row gap-2.5">
          {meta.map(([Glyph, text]) => (
            <View key={text} className="flex-row items-center gap-1">
              <Glyph size={13} color={colors.mutedForeground} />
              <Text className="font-sans text-[12px] text-muted-foreground">{text}</Text>
            </View>
          ))}
        </View>
      </View>
      <ChevronRight size={18} color={colors.mutedForeground} />
    </Pressable>
  );
}
