import { router } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { Text } from "@/shared/ui";

/**
 * The payment gateway (payOS) sends the browser back here. The payment sheet still open underneath
 * asks Finance for the real result, so this screen only steps back to it.
 */
export default function PaymentReturnRoute() {
  const { colors } = useTheme();
  useEffect(() => {
    const timer = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace("/");
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View accessibilityLabel="Đang quay về Wolfari" className="flex-1 items-center justify-center gap-3 bg-background">
      <ActivityIndicator color={colors.primary} />
      <Text size="sm" tone="muted">
        Đang quay về Wolfari…
      </Text>
    </View>
  );
}
