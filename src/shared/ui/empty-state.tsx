import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { Heading, Text } from "./text";

/** Web EmptyState: dashed rounded box, primary-soft icon circle, title + body, optional actions. */
export function EmptyState({ icon: Glyph, art, title, body, children }: { icon?: LucideIcon; art?: ReactNode; title: string; body?: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View className="items-center gap-3 rounded-xl border-2 border-dashed border-border px-6 py-10">
      {art ??
        (Glyph && (
          <View className="h-16 w-16 items-center justify-center rounded-full bg-primary-soft">
            <Glyph size={28} color={colors.primary} />
          </View>
        ))}
      <Heading level={2} className="text-center">
        {title}
      </Heading>
      {body && (
        <Text tone="muted" className="max-w-[300px] text-center">
          {body}
        </Text>
      )}
      {children && <View className="mt-2 gap-2.5 self-stretch">{children}</View>}
    </View>
  );
}
