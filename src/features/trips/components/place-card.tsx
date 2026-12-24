import { Image } from "expo-image";
import { openURL } from "expo-linking";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { BadgeCheck, MapPin, Shirt } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "@/shared/ui/cn";
import { durationLabel } from "../model/place";
import type { PlaceItem } from "../model/place-item";
import { MAP_TONES } from "./trip-map.types";

/** A place row in the map sheet (web-new place row): photo or pin, name, details, then actions. */
export function PlaceCard({
  place,
  tone,
  marker,
  selected,
  meta,
  onPress,
  children,
}: {
  place: PlaceItem;
  tone: "saved" | "result" | "stop";
  marker?: string;
  selected?: boolean;
  /** Extra line under the details, e.g. "Ngày 1 · 3 hoạt động". */
  meta?: string;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const pin = MAP_TONES[tone === "stop" && marker === "1" ? "start" : tone];
  const details = [place.categoryLabel, durationLabel(place.durationMin)].filter(Boolean).join(" · ");
  const badge = marker && (
    <View style={{ backgroundColor: pin.fill }} className="h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-surface px-1">
      <Text style={{ color: pin.text }} className="font-sans-extrabold text-[10px]">
        {marker}
      </Text>
    </View>
  );
  return (
    <View className={cn("gap-2.5 rounded-[18px] border bg-surface p-2.5", selected ? "border-primary bg-primary-soft/40" : "border-border")}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Xem chi tiết ${place.name}`}
        disabled={!onPress}
        onPress={onPress}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <View className="h-14 w-14">
          {place.photo ? (
            <Image
              source={{ uri: place.photo.uri }}
              contentFit="cover"
              transition={150}
              recyclingKey={place.id}
              accessibilityLabel={`Ảnh ${place.name}`}
              style={{ width: 56, height: 56, borderRadius: 14 }}
            />
          ) : (
            <View className="h-14 w-14 items-center justify-center rounded-[14px] bg-surface-muted">
              {place.icon && !marker ? <Text className="text-[22px]">{place.icon}</Text> : <MapPin size={22} color={colors.mutedForeground} />}
            </View>
          )}
          {badge && <View className="absolute -left-1.5 -top-1.5">{badge}</View>}
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <View className="flex-row items-center gap-1">
            <Text numberOfLines={2} className="flex-shrink font-sans-bold text-[15px] leading-[20px] text-ink">
              {place.name}
            </Text>
            {place.verified && <BadgeCheck size={14} color={colors.success} />}
          </View>
          {!!details && <Text className="font-sans-semibold text-[12px] text-primary">{details}</Text>}
          {tone !== "stop" && !!place.address && (
            <Text numberOfLines={1} className="font-sans text-[12px] text-muted-foreground">
              {place.address}
            </Text>
          )}
          {!!meta && <Text className={cn("font-sans-semibold text-[12px]", meta.startsWith("✓") ? "text-success" : "text-muted-foreground")}>{meta}</Text>}
          {!!place.dressHint && (
            <View className="flex-row items-center gap-1">
              <Shirt size={12} color={colors.mutedForeground} />
              <Text numberOfLines={1} className="flex-shrink font-sans text-[12px] text-muted-foreground">
                Nên mặc: {place.dressHint}
              </Text>
            </View>
          )}
        </View>
      </Pressable>
      {place.photo && (
        <Pressable accessibilityRole="link" accessibilityLabel={`Nguồn ảnh: ${place.photo.attribution}`} onPress={() => void openURL(place.photo!.sourceUrl).catch(() => {})} className="-mt-1.5">
          <Text numberOfLines={1} className="font-sans text-[10.5px] text-muted-foreground">
            Ảnh: {place.photo.attribution}
          </Text>
        </Pressable>
      )}
      {children && tone !== "stop" && <View className="flex-row flex-wrap gap-2">{children}</View>}
    </View>
  );
}
