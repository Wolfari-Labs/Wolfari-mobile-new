import { Image } from "expo-image";
import { openURL } from "expo-linking";
import { useRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import type { Box } from "@/features/shell/model/page-flight";
import { BadgeCheck, MapPin, Shirt } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "@/shared/ui/cn";
import { durationLabel } from "../model/place";
import type { PlaceItem } from "../model/place-item";
import { THUMB_RADIUS } from "../model/photo-flight";
import { usePlaceSelection } from "./place-selection";
import { MAP_TONES } from "./trip-map.types";

/** The photo of a row. It is gone while it fills the place page, and lands with a small bounce. */
function Thumb({ row, place }: { row: string; place: PlaceItem }) {
  const { away } = usePlaceSelection();
  const scale = useSharedValue(1);
  useAnimatedReaction(
    () => away.get() === row,
    (gone, before) => {
      if (gone || !before) return;
      scale.set(1.1);
      scale.set(withTiming(1, { duration: 260, easing: Easing.bezier(0.2, 1.35, 0.4, 1), reduceMotion: ReduceMotion.Never }));
    },
  );
  const style = useAnimatedStyle(() => ({ opacity: away.get() === row ? 0 : 1, transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={style}>
      <Image
        source={{ uri: place.photo!.uri }}
        contentFit="cover"
        transition={150}
        recyclingKey={place.id}
        accessibilityLabel={`Ảnh ${place.name}`}
        style={{ width: 56, height: 56, borderRadius: THUMB_RADIUS }}
      />
    </Animated.View>
  );
}

/** A place row in the map sheet (web-new place row): photo or pin, name, details, then actions. */
export function PlaceCard({
  row,
  place,
  tone,
  marker,
  selected,
  meta,
  onPress,
  children,
}: {
  /** Tells this row from another one with the same place. */
  row: string;
  place: PlaceItem;
  tone: "saved" | "result" | "stop";
  marker?: string;
  selected?: boolean;
  /** Extra line under the details, e.g. "Ngày 1 · 3 hoạt động". */
  meta?: string;
  /** Receives where the photo of the row is on the screen, when it has one. */
  onPress?: (photo?: Box) => void;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const thumb = useRef<ComponentRef<typeof View>>(null);
  const press = () => {
    if (!place.photo || !thumb.current) return onPress?.();
    thumb.current.measureInWindow((x, y, width, height) => onPress?.({ x, y, width, height }));
  };
  const pin = MAP_TONES[tone === "stop" && marker === "1" ? "start" : tone];
  const details = [place.categoryLabel, durationLabel(place.durationMin)].filter(Boolean).join(" · ");
  const badge = marker && (
    <View style={{ backgroundColor: pin.fill }} className="h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-surface px-1">
      <Text style={{ color: pin.text }} className="font-sans-extrabold text-[11px]">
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
        onPress={press}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <View ref={thumb} collapsable={false} className="h-14 w-14">
          {place.photo ? (
            <Thumb row={row} place={place} />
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
          <Text numberOfLines={1} className="font-sans text-[11px] text-muted-foreground">
            Ảnh: {place.photo.attribution}
          </Text>
        </Pressable>
      )}
      {children && tone !== "stop" && <View className="flex-row flex-wrap gap-2">{children}</View>}
    </View>
  );
}
