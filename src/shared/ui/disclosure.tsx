import { ChevronDown } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Info } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";

/**
 * Background detail that stays out of the way: one quiet line that opens on demand. Keep errors
 * and anything the user must act on visible instead.
 */
export function Disclosure({ title, points, children }: { title: string; points?: string[]; children?: ReactNode }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${open ? "Ẩn" : "Xem"}: ${title}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        hitSlop={6}
        className="min-h-9 flex-row items-center gap-1.5 self-start active:opacity-70"
      >
        <Info size={15} color={colors.mutedForeground} />
        <Text className="font-sans-semibold text-[13px] text-muted-foreground">{title}</Text>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <ChevronDown size={15} color={colors.mutedForeground} />
        </View>
      </Pressable>
      {open && (
        <View className="gap-1.5 rounded-[14px] bg-surface-muted px-3.5 py-3">
          {points?.map((point) => (
            <View key={point} className="flex-row gap-2">
              <Text className="font-sans-bold text-[13px] text-primary">•</Text>
              <Text className="flex-1 font-sans text-[13px] leading-[19px] text-muted-foreground">{point}</Text>
            </View>
          ))}
          {children}
        </View>
      )}
    </View>
  );
}
