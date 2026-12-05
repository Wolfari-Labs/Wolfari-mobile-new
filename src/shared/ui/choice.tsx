import type { LucideIcon } from "lucide-react-native";
import { Pressable, Switch as RNSwitch, Text, View } from "react-native";
import { Check } from "lucide-react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "./cn";

/** Filter / pick chip: bordered pill, selected = primary-soft. */
export function Chip({ label, selected = false, icon: Glyph, count, onPress }: { label: string; selected?: boolean; icon?: LucideIcon; count?: number | string; onPress?: () => void }) {
  const { colors } = useTheme();
  const fg = selected ? colors.primarySoftForeground : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn("h-9 flex-row items-center gap-1.5 rounded-full border px-3.5 active:opacity-80", selected ? "border-primary bg-primary-soft" : "border-border bg-surface")}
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
    </Pressable>
  );
}

/** Segmented control on surface-muted; the selected segment is a raised surface pill. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row rounded-full bg-surface-muted p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            className={cn("h-10 flex-1 items-center justify-center rounded-full", on && "bg-surface shadow-sm")}
          >
            <Text className={cn("text-[14px]", on ? "font-sans-bold text-foreground" : "font-sans-semibold text-muted-foreground")}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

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
