import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, Pressable, Text, View, type PressableProps } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import type { Palette } from "@/shared/theme/tokens";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dangerSoft" | "link";
type Size = "sm" | "md" | "lg";

const BOX: Record<Variant, string> = {
  primary: "bg-primary border-primary",
  secondary: "bg-primary-soft border-primary-soft",
  outline: "bg-surface border-input",
  ghost: "bg-transparent border-transparent",
  danger: "bg-danger border-danger",
  dangerSoft: "bg-danger-soft border-danger-soft",
  link: "bg-transparent border-transparent",
};
const LABEL: Record<Variant, keyof Palette> = {
  primary: "primaryForeground",
  secondary: "primarySoftForeground",
  outline: "foreground",
  ghost: "foreground",
  danger: "primaryForeground",
  dangerSoft: "danger",
  link: "primary",
};
const HEIGHT: Record<Size, string> = { sm: "min-h-9 px-3.5", md: "min-h-11 px-5", lg: "min-h-[52px] px-6" };
const FONT: Record<Size, string> = { sm: "text-[14px]", md: "text-[15px]", lg: "text-[16px]" };

/** Web-new Button: rounded-full, semibold, flat. `lg` is the mobile CTA height. */
export function Button({
  label,
  variant = "primary",
  size = "lg",
  icon: Glyph,
  loading = false,
  disabled,
  block = size === "lg",
  className,
  ...rest
}: Omit<PressableProps, "children"> & {
  label: string;
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  loading?: boolean;
  block?: boolean;
  className?: string;
}) {
  const { colors } = useTheme();
  const fg = colors[LABEL[variant]];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: loading }}
      disabled={off}
      {...rest}
      className={cn(
        "flex-row items-center justify-center gap-2 rounded-full border",
        BOX[variant],
        HEIGHT[size],
        block ? "self-stretch" : "self-start",
        off && "opacity-50",
        "active:opacity-80",
        className,
      )}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : Glyph ? <Glyph size={size === "sm" ? 16 : 18} color={fg} strokeWidth={2.2} /> : null}
      <Text style={{ color: fg }} className={cn("font-sans-semibold", FONT[size], variant === "link" && "underline")}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Round 44px icon button with an accessible name. */
export function IconButton({ icon: Glyph, label, variant = "outline", size = 44, className, ...rest }: Omit<PressableProps, "children"> & {
  icon: LucideIcon;
  label: string;
  variant?: "outline" | "ghost" | "primary";
  size?: number;
  className?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      {...rest}
      style={{ width: size, height: size }}
      className={cn(
        "items-center justify-center rounded-full active:opacity-70",
        variant === "outline" && "border border-border bg-surface",
        variant === "primary" && "bg-primary",
        className,
      )}
    >
      <Glyph size={Math.round(size * 0.44)} color={variant === "primary" ? colors.primaryForeground : colors.ink} strokeWidth={2} />
    </Pressable>
  );
}

/** Spacer that keeps rows aligned when a header has no right-hand action. */
export function IconSpacer({ size = 44 }: { size?: number }) {
  return <View style={{ width: size, height: size }} />;
}
