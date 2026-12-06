import { View, type ViewProps } from "react-native";

import { shadowCard } from "@/shared/theme/tokens";
import { cn } from "./cn";

/** Web Card / section: rounded 22px, 1px border, surface, soft shadow. */
export function Card({ className, flat = false, style, ...rest }: ViewProps & { className?: string; flat?: boolean }) {
  return <View {...rest} style={[flat ? null : shadowCard, style]} className={cn("rounded-card border border-border bg-surface", className)} />;
}

/** Hairline divider, optionally inset to line up after a leading icon. */
export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={{ marginLeft: inset }} className="h-px bg-border" />;
}
