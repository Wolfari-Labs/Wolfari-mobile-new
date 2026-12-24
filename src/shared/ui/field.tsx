import { EyeOff, type LucideIcon } from "lucide-react-native";
import { useState, type ReactNode, type Ref } from "react";
import { Pressable, Text, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";

import { Eye } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "./cn";

/** Web Label + Input: 14px semibold label, 48px field rounded 12px, hint 13px muted, error in danger. */
export function TextField({
  label,
  hideLabel = false,
  icon: Glyph,
  hint,
  error,
  right,
  secureTextEntry,
  multiline,
  ref,
  className,
  ...rest
}: TextInputProps & {
  label: string;
  /** Keep the label for screen readers only (search boxes). */
  hideLabel?: boolean;
  icon?: LucideIcon;
  hint?: string;
  error?: string;
  right?: ReactNode;
  ref?: Ref<TextInputInstance>;
  className?: string;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const border = error ? "border-danger" : focused ? "border-primary" : "border-input";
  return (
    <View className={cn("gap-1.5", className)}>
      {!hideLabel && <Text className="font-sans-semibold text-[14px] text-foreground">{label}</Text>}
      <View className={cn("flex-row items-center gap-2 rounded-md border bg-surface px-3.5", multiline ? "min-h-[96px] py-2.5" : "h-12", border)}>
        {Glyph && <Glyph size={18} color={colors.mutedForeground} strokeWidth={2} />}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.mutedForeground}
          secureTextEntry={secureTextEntry && !revealed}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          className={cn("flex-1 font-sans text-[16px] text-foreground", multiline ? "min-h-[76px]" : "h-full")}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            hitSlop={12}
            onPress={() => setRevealed((v) => !v)}
          >
            {revealed ? <EyeOff size={20} color={colors.mutedForeground} /> : <Eye size={20} color={colors.mutedForeground} />}
          </Pressable>
        )}
        {right}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" className="font-sans-medium text-[13px] leading-[18px] text-danger">
          {error}
        </Text>
      ) : hint ? (
        <Text className="font-sans text-[13px] leading-[18px] text-muted-foreground">{hint}</Text>
      ) : null}
    </View>
  );
}
