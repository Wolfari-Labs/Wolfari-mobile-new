import { ChevronRight, type LucideIcon } from "lucide-react-native";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { IconTile, type Tone } from "./badge";
import { cn } from "./cn";

/** Settings-style group: small uppercase title, then rows in one rounded card with inset dividers. */
export function ListGroup({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View className="gap-2">
      {title && (
        <Text accessibilityRole="header" className="px-1 font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">
          {title}
        </Text>
      )}
      <View className="overflow-hidden rounded-xl border border-border bg-surface">
        {rows.map((row, index) => (
          <Fragment key={row.key ?? index}>
            {index > 0 && <View className="ml-[68px] h-px bg-border" />}
            {row}
          </Fragment>
        ))}
      </View>
      {footer && <Text className="px-1 text-center font-sans text-[12px] text-muted-foreground">{footer}</Text>}
    </View>
  );
}

/** One row: tone icon tile, title + optional subtitle, optional value/badge, chevron when it navigates. */
export function ListRow({ icon, tone = "primary", title, subtitle, value, badge, danger = false, chevron, right, onPress, disabled }: {
  icon?: LucideIcon;
  tone?: Tone;
  title: string;
  subtitle?: string;
  value?: string;
  badge?: number;
  danger?: boolean;
  chevron?: boolean;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const showChevron = chevron ?? (!!onPress && !danger);
  const body = (
    <>
      {icon && <IconTile icon={icon} tone={danger ? "danger" : tone} size={40} />}
      <View className="flex-1 gap-0.5">
        <Text className={cn("font-sans-semibold text-[15px]", danger ? "text-danger" : "text-ink")}>{title}</Text>
        {subtitle && <Text className="font-sans text-[13px] leading-[18px] text-muted-foreground">{subtitle}</Text>}
      </View>
      {value && <Text className="font-sans text-[14px] text-muted-foreground">{value}</Text>}
      {!!badge && (
        <View className="h-[22px] min-w-[22px] items-center justify-center rounded-full bg-primary px-1.5">
          <Text className="font-sans-bold text-[12px] text-primary-foreground">{badge > 99 ? "99+" : badge}</Text>
        </View>
      )}
      {right}
      {showChevron && <ChevronRight size={18} color={colors.mutedForeground} />}
    </>
  );
  const row = "min-h-[60px] flex-row items-center gap-3 px-4 py-3";
  if (!onPress) return <View className={row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value, badge ? `${badge} mới` : undefined].filter(Boolean).join(", ")}
      disabled={disabled}
      onPress={onPress}
      className={cn(row, "active:bg-surface-muted", disabled && "opacity-50")}
    >
      {body}
    </Pressable>
  );
}
