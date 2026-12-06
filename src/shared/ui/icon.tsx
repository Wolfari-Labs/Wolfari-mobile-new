import type { LucideIcon } from "lucide-react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import type { Palette } from "@/shared/theme/tokens";

/** Lucide stroke icon (same set as web-new), coloured from the theme by default. */
export function Icon({ as: Glyph, size = 20, color, tone = "foreground", strokeWidth = 2 }: {
  as: LucideIcon;
  size?: number;
  color?: string;
  tone?: keyof Palette;
  strokeWidth?: number;
}) {
  const { colors } = useTheme();
  return <Glyph size={size} color={color ?? colors[tone]} strokeWidth={strokeWidth} aria-hidden />;
}
