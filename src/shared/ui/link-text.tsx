import { Pressable, Text } from "react-native";

import { cn } from "./cn";

/** Inline text link with a 44px touch target. */
export function LinkText({ label, onPress, disabled, className, align = "center" }: { label: string; onPress: () => void; disabled?: boolean; className?: string; align?: "center" | "end" | "start" }) {
  return (
    <Pressable
      accessibilityRole="link"
      disabled={disabled}
      onPress={onPress}
      className={cn("min-h-11 justify-center active:opacity-70", align === "end" ? "self-end" : align === "start" ? "self-start" : "self-center", className)}
    >
      <Text className="font-sans-semibold text-[14px] text-primary">{label}</Text>
    </Pressable>
  );
}
