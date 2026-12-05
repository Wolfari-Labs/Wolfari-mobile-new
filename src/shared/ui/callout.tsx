import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { TONES, type Tone } from "./badge";

/** Inline notice (web: rounded-xl soft background, 13px medium text). */
export function Callout({ icon: Glyph, tone = "neutral", children, live = false }: { icon?: LucideIcon; tone?: Tone; children: ReactNode; live?: boolean }) {
  const { colors } = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View
      accessibilityLiveRegion={live ? "polite" : "none"}
      style={{ backgroundColor: colors[bg] }}
      className="flex-row items-start gap-2.5 rounded-[14px] px-3.5 py-3"
    >
      {Glyph && <Glyph size={18} color={colors[fg]} strokeWidth={2} />}
      <Text style={{ color: colors[fg] }} className="flex-1 font-sans-medium text-[13px] leading-[19px]">
        {children}
      </Text>
    </View>
  );
}
