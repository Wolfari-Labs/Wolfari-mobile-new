import { Check, Ellipsis } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { CircleAlert } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "@/shared/ui/cn";
import type { Activity } from "../types";
import { activityTimeLabel } from "../utils";

/** The numbered place a stop belongs to: same number as its pin on the map. */
export type StopPlace = { number: number; name: string };

export function PlaceNumber({ number, size = 18 }: { number: number; size?: number }) {
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center rounded-full bg-primary">
      <Text style={{ fontSize: Math.max(11, size * 0.56) }} className="font-sans-extrabold text-primary-foreground">
        {number}
      </Text>
    </View>
  );
}

/** Title, place line and warning: shared by the timeline row and its reorder (edit-mode) twin. */
export function ActivityText({ activity, place, warning }: { activity: Activity; place?: StopPlace; warning?: string }) {
  const { colors } = useTheme();
  const done = activity.status === "COMPLETED";
  return (
    <View className="min-w-0 flex-1 gap-[3px]">
      <Text className={cn("font-sans-semibold text-[15px] leading-[21px]", done ? "text-muted-foreground line-through" : "text-ink")}>{activity.title}</Text>
      {place && (
        <View className="flex-row items-center gap-1">
          <PlaceNumber number={place.number} />
          <Text numberOfLines={1} className="flex-shrink font-sans text-[12px] text-muted-foreground">
            {place.name}
          </Text>
        </View>
      )}
      {warning && (
        <View className="flex-row items-start gap-1.5">
          <CircleAlert size={14} color={colors.warning} />
          <Text className="flex-1 font-sans-medium text-[12px] leading-[17px] text-warning">{warning}</Text>
        </View>
      )}
    </View>
  );
}

/** Time column: tabular, muted; "Chưa định giờ" wraps under the 44px column. */
export function ActivityTime({ label, tone = "default" }: { label: string; tone?: "default" | "changed" | "cleared" | "untimed" }) {
  return (
    <Text
      className={cn(
        "w-11 pt-0.5 font-sans-bold text-[12px] leading-[16px]",
        tone === "default" && "text-muted-foreground",
        tone === "untimed" && "text-[11px] text-muted-foreground",
        tone === "changed" && "text-success",
        tone === "cleared" && "text-warning line-through",
      )}
      style={{ fontVariant: ["tabular-nums"] }}
    >
      {label}
    </Text>
  );
}

/** One activity on the day plan (web-new itinerary row): time, done circle, title, options. */
export function ActivityRow({
  activity,
  timezone,
  place,
  warning,
  onToggle,
  toggling,
  onPress,
  onLongPress,
  right,
}: {
  activity: Activity;
  timezone: string;
  place?: StopPlace;
  warning?: string;
  /** Marks it done or not done; omitted for viewers who cannot complete. */
  onToggle?: () => void;
  toggling?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  right?: ReactNode;
}) {
  const { colors } = useTheme();
  const done = activity.status === "COMPLETED";
  const time = activityTimeLabel(activity, timezone);
  return (
    <View className={cn("flex-row items-start gap-2.5 rounded-[14px] px-2 py-2.5", warning && "bg-warning-soft/50")}>
      <ActivityTime label={time} tone={activity.starts_at ? "default" : "untimed"} />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Hoàn thành ${activity.title}`}
        accessibilityState={{ checked: done, disabled: !onToggle || toggling }}
        disabled={!onToggle || toggling}
        hitSlop={10}
        onPress={onToggle}
        className={cn(
          "mt-px h-5 w-5 items-center justify-center rounded-full border-2",
          done ? "border-primary bg-primary" : "border-input bg-surface",
          (!onToggle || toggling) && !done && "opacity-60",
        )}
      >
        {done && <Check size={12} color={colors.primaryForeground} strokeWidth={3} />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[activity.title, time, place?.name, done ? "đã hoàn thành" : undefined, warning].filter(Boolean).join(", ")}
        accessibilityHint={onLongPress ? "Chạm để xem. Nhấn giữ để sắp xếp lịch trình." : undefined}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={400}
        className="min-w-0 flex-1 flex-row items-start gap-2 active:opacity-70"
      >
        <ActivityText activity={activity} place={place} warning={warning} />
        {right ?? (
          <View className="-mt-1.5 h-8 w-8 items-center justify-center">
            <Ellipsis size={18} color={colors.mutedForeground} />
          </View>
        )}
      </Pressable>
    </View>
  );
}
