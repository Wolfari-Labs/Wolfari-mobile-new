import type { ComponentProps } from "react";
import { Pressable, Text, View } from "react-native";

import { cn } from "./cn";
import { TextField } from "./field";
import { groupMoney, moneyDigits, moneyWords } from "./money-input";

type Props = Omit<ComponentProps<typeof TextField>, "keyboardType" | "maxLength" | "value" | "onChangeText"> & {
  value: string;
  onChangeText: (digits: string) => void;
  maxDigits?: number;
  /** One-tap amounts under the field, e.g. 100k / 500k. */
  presets?: readonly { label: string; value: string }[];
};

export const MONEY_PRESETS = [
  { label: "100k", value: "100000" },
  { label: "200k", value: "200000" },
  { label: "500k", value: "500000" },
  { label: "1tr", value: "1000000" },
  { label: "2tr", value: "2000000" },
] as const;

/** Shows "1.500.000 ₫" while typing; reports only the digits back. */
export function MoneyField({ value, onChangeText, maxDigits = 19, placeholder = "0", presets, editable = true, ...props }: Props) {
  const words = moneyWords(value);
  return (
    <View className="gap-2">
      <TextField
        {...props}
        editable={editable}
        value={groupMoney(value)}
        onChangeText={(text) => onChangeText(moneyDigits(text, maxDigits))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoCapitalize="none"
        placeholder={placeholder}
        maxLength={maxDigits + Math.floor((maxDigits - 1) / 3)}
        right={<Text className="font-sans-bold text-[16px] text-muted-foreground">₫</Text>}
      />
      {!!words && <Text className="px-1 font-sans-medium text-[12px] text-primary">≈ {words} đồng</Text>}
      {presets && (
        <View className="flex-row flex-wrap gap-2">
          {presets.map((preset) => {
            const on = value === preset.value;
            return (
              <Pressable
                key={preset.value}
                accessibilityRole="button"
                accessibilityLabel={`Điền ${preset.label}`}
                accessibilityState={{ selected: on, disabled: !editable }}
                disabled={!editable}
                onPress={() => onChangeText(preset.value)}
                className={cn("h-8 justify-center rounded-full border px-3 active:opacity-70", on ? "border-primary bg-primary-soft" : "border-border bg-surface")}
              >
                <Text className={cn("font-sans-semibold text-[13px]", on ? "text-primary" : "text-foreground")}>{preset.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
