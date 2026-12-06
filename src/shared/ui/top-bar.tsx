import { router } from "expo-router";
import { ChevronLeft, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { IconButton, IconSpacer } from "./button";

/** Back (or close) button, centred title and an optional right action — the in-app sub-page header. */
export function TopBar({ title, subtitle, close = false, right, onBack }: { title?: string; subtitle?: string; close?: boolean; right?: ReactNode; onBack?: () => void }) {
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")));
  return (
    <View className="min-h-12 flex-row items-center gap-3">
      <IconButton icon={close ? X : ChevronLeft} label={close ? "Đóng" : "Quay lại"} onPress={back} />
      <View className="flex-1 items-center">
        {!!title && (
          <Text accessibilityRole="header" numberOfLines={1} className="font-sans-extrabold text-[17px] tracking-[-0.3px] text-ink">
            {title}
          </Text>
        )}
        {!!subtitle && <Text className="font-sans text-[12px] text-muted-foreground">{subtitle}</Text>}
      </View>
      {right ?? <IconSpacer />}
    </View>
  );
}
