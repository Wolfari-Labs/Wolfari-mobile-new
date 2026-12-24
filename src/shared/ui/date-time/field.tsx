import { ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";

import { CalendarDays, Clock } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "../cn";
import { DateTimePickerDialog } from "./picker";

/** A date (DD/MM/YYYY) or time (HH:mm) field that opens the platform picker. */
export function DateTimeField({
  label,
  value,
  onChange,
  mode = "date",
  minimum,
  disabled = false,
  hideLabel = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mode?: "date" | "time";
  /** Earliest selectable date as DD/MM/YYYY (date mode only). */
  minimum?: string;
  disabled?: boolean;
  hideLabel?: boolean;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const Glyph = mode === "date" ? CalendarDays : Clock;
  return (
    <View className="gap-2">
      {!hideLabel && <Text className="font-sans-semibold text-[14px] text-foreground">{label}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value || "Chưa chọn" }}
        accessibilityHint={mode === "date" ? "Mở bộ chọn ngày" : "Mở bộ chọn giờ"}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        className={cn("h-12 flex-row items-center gap-2.5 rounded-md border border-input bg-surface px-3.5 active:border-primary", disabled && "opacity-50")}
      >
        <Glyph size={18} color={colors.mutedForeground} />
        <Text className={cn("flex-1 font-sans text-[16px]", value ? "text-foreground" : "text-muted-foreground")}>
          {value || (mode === "date" ? "Chọn ngày" : "Chọn giờ")}
        </Text>
        <ChevronDown size={18} color={colors.mutedForeground} />
      </Pressable>
      <DateTimePickerDialog visible={open} title={label} mode={mode} value={value} minimum={minimum} onConfirm={onChange} onClose={() => setOpen(false)} />
    </View>
  );
}
