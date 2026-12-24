import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "./cn";
import { EmptyScene, type SceneName } from "./empty-scene";
import { Heading, Text } from "./text";

type Props = { title: string; body?: string; children?: ReactNode } & (
  | { scene: SceneName; size?: "card" | "page"; icon?: never }
  | { icon: LucideIcon; scene?: never; size?: never }
);

/**
 * Nothing here yet (web EmptyState and EmptyRow). With a `scene` it fills a section (`card`) or a
 * whole screen (`page`, no card around it); with an `icon` it is one line, for small lists that sit
 * next to each other.
 */
export function EmptyState({ scene, size = "card", icon: Glyph, title, body, children }: Props) {
  const { colors } = useTheme();
  if (!scene)
    return (
      <View className="gap-3 rounded-[20px] border border-border bg-surface p-3.5">
        <View className="flex-row items-center gap-3.5">
          <View className="h-[42px] w-[42px] items-center justify-center rounded-[14px] bg-primary-soft">
            {Glyph && <Glyph size={24} color={colors.primary} />}
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text weight="bold" tone="ink" className="text-[14px]">
              {title}
            </Text>
            {body && (
              <Text tone="muted" className="text-[13px] leading-[19px]">
                {body}
              </Text>
            )}
          </View>
        </View>
        {children}
      </View>
    );
  const page = size === "page";
  return (
    <View className={cn("items-center", page ? "py-6" : "rounded-[26px] border border-border bg-surface px-5 pb-6 pt-7")}>
      <EmptyScene name={scene} size={page ? 240 : 168} on={page ? "background" : "surface"} style={{ marginBottom: page ? 24 : 16 }} />
      <Heading level={2} className="text-center">
        {title}
      </Heading>
      {body && (
        <Text tone="muted" className="mt-2 max-w-[300px] text-center">
          {body}
        </Text>
      )}
      {children && <View className="mt-4 gap-2.5 self-stretch">{children}</View>}
    </View>
  );
}
