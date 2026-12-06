import type { LucideIcon } from "lucide-react-native";
import { Text, View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import type { Palette } from "@/shared/theme/tokens";
import { cn } from "./cn";

export type Tone = "neutral" | "primary" | "accent" | "sun" | "success" | "warning" | "danger" | "info";
export const TONES: Record<Tone, [bg: keyof Palette, fg: keyof Palette]> = {
  neutral: ["surfaceMuted", "mutedForeground"],
  primary: ["primarySoft", "primarySoftForeground"],
  accent: ["accentSoft", "accentSoftForeground"],
  sun: ["sunSoft", "sunSoftForeground"],
  success: ["successSoft", "success"],
  warning: ["warningSoft", "warning"],
  danger: ["dangerSoft", "danger"],
  info: ["infoSoft", "info"],
};

/** Web Badge: rounded-full px-2.5, 12px semibold. */
export function Badge({ label, tone = "primary", icon: Glyph, className }: { label: string; tone?: Tone; icon?: LucideIcon; className?: string }) {
  const { colors } = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View style={{ backgroundColor: colors[bg] }} className={cn("h-[22px] flex-row items-center gap-1 self-start rounded-full px-2.5", className)}>
      {Glyph && <Glyph size={12} color={colors[fg]} strokeWidth={2.4} />}
      <Text style={{ color: colors[fg] }} className="font-sans-semibold text-[12px]">
        {label}
      </Text>
    </View>
  );
}

/** Rounded square icon tile in a soft tone, for list rows and summaries. */
export function IconTile({ icon: Glyph, tone = "primary", size = 40, round = false }: { icon: LucideIcon; tone?: Tone; size?: number; round?: boolean }) {
  const { colors } = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : Math.round(size * 0.3), backgroundColor: colors[bg] }} className="items-center justify-center">
      <Glyph size={Math.round(size * 0.48)} color={colors[fg]} strokeWidth={2} />
    </View>
  );
}
