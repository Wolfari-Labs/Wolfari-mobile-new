import type { LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch as RNSwitch, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "./cn";
import { Press } from "./press";

/** Filter / pick chip: bordered pill, selected = primary-soft. */
export function Chip({ label, selected = false, icon: Glyph, count, onPress }: { label: string; selected?: boolean; icon?: LucideIcon; count?: number | string; onPress?: () => void }) {
  const { colors } = useTheme();
  const fg = selected ? colors.primarySoftForeground : colors.ink;
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      face={cn("h-9 flex-row items-center gap-1.5 rounded-full border px-3.5", selected ? "border-primary bg-primary-soft" : "border-border bg-surface")}
    >
      {Glyph && <Glyph size={16} color={fg} strokeWidth={2} />}
      <Text style={{ color: fg }} className="font-sans-semibold text-[13px]">
        {label}
      </Text>
      {count !== undefined && (
        <Text style={{ color: selected ? colors.primarySoftForeground : colors.mutedForeground }} className="font-sans-bold text-[12px]">
          {count}
        </Text>
      )}
    </Press>
  );
}

/** Segmented control on surface-muted; the selected segment is a raised surface pill. */
export function Segmented<T extends string>({ options, value, onChange, label, glide = false }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** The pill slides to the segment that was tapped. */
  glide?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const segment = (width - 8) / options.length;
  const sliding = glide && width > 0;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={glide ? (event) => setWidth(event.nativeEvent.layout.width) : undefined}
      className="flex-row rounded-full bg-surface-muted p-1"
    >
      {sliding && <GlidingPill index={options.findIndex((o) => o.value === value)} segment={segment} />}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            className={cn("h-10 flex-1 items-center justify-center rounded-full", on && !sliding && "bg-surface shadow-sm")}
          >
            <Text className={cn("text-[14px]", on ? "font-sans-bold text-foreground" : "font-sans-semibold text-muted-foreground")}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function GlidingPill({ index, segment }: { index: number; segment: number }) {
  const { reduceMotion } = useAccessibilityPreferences();
  const at = useSharedValue(index);
  useEffect(() => {
    at.set(reduceMotion ? index : withSpring(index, { stiffness: 300, damping: 27, mass: 1, reduceMotion: ReduceMotion.Never }));
  }, [at, index, reduceMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * segment }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.pill, { width: segment }, style]}>
      <View className="h-10 rounded-full bg-surface shadow-sm" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ pill: { position: "absolute", top: 4, left: 4 } });

export function Switch({ value, onValueChange, label, disabled }: { value: boolean; onValueChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <RNSwitch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={onValueChange}
      trackColor={{ false: colors.input, true: colors.primary }}
      thumbColor="#ffffff"
      ios_backgroundColor={colors.input}
    />
  );
}

export function Checkbox({ checked, onChange, label, round = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; round?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      hitSlop={10}
      onPress={() => onChange(!checked)}
      style={{ borderRadius: round ? 999 : 8 }}
      className={cn("h-6 w-6 items-center justify-center border-2", checked ? "border-primary bg-primary" : "border-input bg-surface")}
    >
      {checked && <Check size={14} color={colors.primaryForeground} strokeWidth={3} />}
    </Pressable>
  );
}

/** Checkbox with its visible label; the whole row is the touch target. */
export function CheckRow({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      className={cn("min-h-11 flex-row items-center gap-3 active:opacity-80", disabled && "opacity-50")}
    >
      <View className={cn("h-6 w-6 items-center justify-center rounded-sm border-2", checked ? "border-primary bg-primary" : "border-input bg-surface")}>
        {checked && <Check size={14} color={colors.primaryForeground} strokeWidth={3} />}
      </View>
      <Text className="flex-1 font-sans text-[14px] leading-[20px] text-foreground">{label}</Text>
    </Pressable>
  );
}
