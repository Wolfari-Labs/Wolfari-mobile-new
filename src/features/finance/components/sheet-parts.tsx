import { Check, Plus, type LucideIcon } from "lucide-react-native";
import { useEffect, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { Camera } from "@/shared/ui/brand-lucide";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { TONES, type Tone } from "@/shared/ui/badge";
import { cn } from "@/shared/ui/cn";

export type InfoRowData = { label: string; value: ReactNode; stacked?: boolean; action?: ReactNode };

/** Label / value rows on one bordered card: summaries before a confirm, transfer details. */
export function InfoCard({ rows }: { rows: InfoRowData[] }) {
  if (!rows.length) return null;
  return (
    <View className="rounded-card border border-border bg-surface px-4">
      {rows.map((row, index) => (
        <View
          key={`${row.label}-${index}`}
          className={cn("min-h-[52px] flex-row items-center gap-3 py-2.5", index > 0 && "border-t border-border", row.stacked && "items-start py-3")}
        >
          <View className={cn("min-w-0 flex-1 gap-0.5", !row.stacked && "flex-row items-center justify-between gap-3")}>
            <Text className="font-sans text-[14px] text-muted-foreground">{row.label}</Text>
            {typeof row.value === "string" ? (
              <Text selectable className={cn("flex-shrink font-sans-bold text-[15px] leading-[21px] text-ink", !row.stacked && "text-right")}>
                {row.value}
              </Text>
            ) : (
              row.value
            )}
          </View>
          {row.action}
        </View>
      ))}
    </View>
  );
}

/** Centred status head of a result sheet: tone circle with an icon, title, message. */
export function StatusHead({ icon: Glyph, tone = "primary", title, message }: { icon: LucideIcon; tone?: Tone; title: string; message?: string }) {
  const { colors } = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View className="items-center gap-2 pt-1">
      <View style={{ backgroundColor: colors[bg] }} className="mb-1 h-[72px] w-[72px] items-center justify-center rounded-full">
        <Glyph size={32} color={colors[fg]} strokeWidth={2.2} />
      </View>
      <Text accessibilityRole="header" className="text-center font-sans-extrabold text-[20px] leading-[26px] text-ink">
        {title}
      </Text>
      {message && <Text className="max-w-[320px] text-center font-sans text-[14px] leading-[21px] text-muted-foreground">{message}</Text>}
    </View>
  );
}

/** One step of a vertical progress timeline (done, current, waiting). */
export function Step({ state, title, detail, last = false }: { state: "done" | "current" | "todo"; title: string; detail?: string; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${title}${detail ? `, ${detail}` : ""}, ${state === "done" ? "đã xong" : state === "current" ? "đang chờ" : "chưa tới"}`}
      className="flex-row gap-3"
    >
      <View className="w-6 items-center">
        {state === "done" ? (
          <View className="h-6 w-6 items-center justify-center rounded-full bg-success">
            <Check size={14} color={colors.primaryForeground} strokeWidth={3} />
          </View>
        ) : (
          <View className={cn("h-6 w-6 rounded-full bg-surface", state === "current" ? "border-[3px] border-primary" : "border-2 border-dashed border-input")} />
        )}
        {!last && <View className="my-1 w-0.5 flex-1 bg-border" />}
      </View>
      <View className={cn("min-w-0 flex-1 gap-0.5", !last && "pb-4")}>
        <Text className={cn("font-sans-bold text-[15px] leading-[21px]", state === "todo" ? "text-muted-foreground" : "text-ink")}>{title}</Text>
        {detail && <Text className="font-sans text-[13px] text-muted-foreground">{detail}</Text>}
      </View>
    </View>
  );
}

/** Spinner ring around an icon for "waiting on the bank" states. */
export function WaitSpinner({ icon: Glyph }: { icon: LucideIcon }) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    turn.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [reduceMotion, turn]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <View style={{ width: 52, height: 52 }}>
      <Animated.View
        style={[
          { position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderRadius: 30, borderWidth: 3, borderColor: "transparent", borderTopColor: colors.primary, borderRightColor: colors.primary },
          ring,
        ]}
      />
      <View style={{ flex: 1, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
        <Glyph size={22} color={colors.primary} />
      </View>
    </View>
  );
}

/** Small uppercase heading above a group inside a sheet or a section. */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="px-1 font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">
      {children}
    </Text>
  );
}

/** Dashed tile that opens the photo library for a receipt or transfer proof. */
export function ReceiptPick({ disabled, onPress, title = "Đính kèm ảnh chứng từ" }: { disabled?: boolean; onPress(): void; title?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Ảnh JPEG hoặc PNG, tối đa 10 MiB"
      disabled={disabled}
      onPress={onPress}
      className={cn("min-h-[68px] flex-row items-center gap-3 rounded-[18px] border-[1.5px] border-dashed border-input bg-surface px-3.5 py-3 active:opacity-70", disabled && "opacity-50")}
    >
      <View className="h-11 w-11 items-center justify-center rounded-[14px] bg-primary-soft">
        <Camera size={20} color={colors.primary} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-bold text-[15px] text-ink">{title}</Text>
        <Text className="font-sans text-[12px] text-muted-foreground">Không bắt buộc · JPG/PNG, tối đa 10 MiB</Text>
      </View>
      <Plus size={18} color={colors.primary} />
    </Pressable>
  );
}
