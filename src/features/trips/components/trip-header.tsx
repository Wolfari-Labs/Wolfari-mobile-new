import { router } from "expo-router";
import { ChevronLeft, Ellipsis, UserPlus } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { CalendarDays } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { IconButton } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { Press } from "@/shared/ui/press";
import { shortRange, statusLook } from "../model/trip-display";
import type { Plan, Trip } from "../types";
import { activityDay, tripDays } from "../utils";
import { useLeaveTrip } from "./trip-navigation";

function Ring({ value, size = 18, stroke = 2.5 }: { value: number; size?: number; stroke?: number }) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceSunken} strokeWidth={stroke} fill="none" />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={colors.primary}
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${length} ${length}`}
        strokeDashoffset={length * (1 - Math.min(1, Math.max(0, value)))}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </Svg>
  );
}

function Chip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <View accessible accessibilityLabel={label} className="h-9 flex-row items-center gap-2 rounded-full border border-border bg-surface px-3.5">
      {children}
    </View>
  );
}

/** Days of the trip that already hold at least one activity. */
export function plannedDays(trip: Trip, plan: Plan) {
  const days = tripDays(trip);
  const used = new Set(plan.activities.map((activity) => activityDay(activity, trip.timezone)));
  return { planned: days.filter((day) => used.has(day)).length, total: days.length };
}

/** Trip workspace header (web-new TripHeader): back, name, invite, settings, then fact chips. */
export function TripHeader({ trip, plan }: { trip: Trip; plan: Plan }) {
  const { colors } = useTheme();
  const leave = useLeaveTrip();
  const { planned, total } = plannedDays(trip, plan);
  const status = statusLook[trip.lifecycle];
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <IconButton icon={ChevronLeft} label="Tất cả chuyến đi" variant="ghost" size={36} onPress={leave} />
        <View className={cn("h-2 w-2 rounded-full", status.tone === "accent" ? "bg-warning" : status.tone === "neutral" ? "bg-muted-foreground" : "bg-primary")} />
        <Text accessibilityRole="header" numberOfLines={1} className="flex-1 font-sans-extrabold text-[19px] tracking-[-0.4px] text-ink">
          {trip.name}
        </Text>
        {trip.lifecycle !== "ARCHIVED" && (trip.permissions.can_invite ?? trip.current_membership.role === "OWNER") && (
          <Press
            className="min-h-12"
            accessibilityRole="button"
            accessibilityLabel="Mời bạn đồng hành"
            onPress={() => router.push({ pathname: "/trip/[id]/invite", params: { id: trip.id } })}
            face="h-9 flex-row items-center gap-1.5 rounded-full bg-primary px-3"
          >
            <UserPlus size={16} color={colors.primaryForeground} />
            <Text className="font-sans-semibold text-[14px] text-primary-foreground">Mời</Text>
          </Press>
        )}
        <IconButton icon={Ellipsis} label="Cài đặt chuyến đi" variant="ghost" size={36} onPress={() => router.push({ pathname: "/trip/[id]/settings", params: { id: trip.id } })} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        <Chip label={`Trạng thái: ${status.label}`}>
          <Text className="font-sans-semibold text-[13px] text-ink">{status.label}</Text>
        </Chip>
        <Chip label={`Thời gian ${shortRange(trip)}`}>
          <CalendarDays size={16} color={colors.mutedForeground} />
          <Text className="font-sans-semibold text-[13px] text-ink">{shortRange(trip)}</Text>
        </Chip>
        <Chip label={`${planned} trên ${total} ngày đã lên kế hoạch`}>
          <Ring value={total ? planned / total : 0} />
          <Text className="font-sans-semibold text-[13px] text-ink">
            {planned}/{total} ngày đã lên kế hoạch
          </Text>
        </Chip>
      </ScrollView>
    </View>
  );
}
