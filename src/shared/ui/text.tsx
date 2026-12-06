import { Text as RNText, type TextProps } from "react-native";

import { cn } from "./cn";

const WEIGHT = {
  regular: "font-sans",
  medium: "font-sans-medium",
  semibold: "font-sans-semibold",
  bold: "font-sans-bold",
  extrabold: "font-sans-extrabold",
} as const;
const TONE = {
  default: "text-foreground",
  muted: "text-muted-foreground",
  ink: "text-ink",
  primary: "text-primary",
  danger: "text-danger",
  warning: "text-warning",
  success: "text-success",
  inverse: "text-white",
} as const;
const SIZE = { xs: "text-[11px]", sm: "text-[13px] leading-[19px]", md: "text-[15px] leading-[22px]", lg: "text-[17px] leading-[24px]" } as const;

export type TextTone = keyof typeof TONE;
type Props = TextProps & { weight?: keyof typeof WEIGHT; tone?: TextTone; size?: keyof typeof SIZE; className?: string };

/** Body text: Be Vietnam Pro, 15px by default, as on the web. */
export function Text({ weight = "regular", tone = "default", size = "md", className, ...rest }: Props) {
  return <RNText {...rest} className={cn(WEIGHT[weight], TONE[tone], SIZE[size], className)} />;
}

/** Page and section titles: Be Vietnam Pro 800 with tight tracking (web h1/h2/h3). */
export function Heading({ level = 1, className, ...rest }: TextProps & { level?: 1 | 2 | 3; className?: string }) {
  const style =
    level === 1
      ? "text-[28px] leading-[32px] tracking-[-0.8px]"
      : level === 2
        ? "text-[20px] leading-[25px] tracking-[-0.4px]"
        : "text-[15px] leading-[20px]";
  return (
    <RNText
      accessibilityRole="header"
      {...rest}
      className={cn(level === 3 ? "font-sans-bold" : "font-sans-extrabold", "text-ink", style, className)}
    />
  );
}

/** Fraunces display line — onboarding and sign-in only. */
export function Display({ className, ...rest }: TextProps & { className?: string }) {
  return (
    <RNText
      accessibilityRole="header"
      {...rest}
      className={cn("font-display text-[32px] leading-[36px] tracking-[-0.6px] text-ink", className)}
    />
  );
}

/** 11px extrabold uppercase label used above sections and stats. */
export function Eyebrow({ className, ...rest }: TextProps & { className?: string }) {
  return <RNText {...rest} className={cn("font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground", className)} />;
}
