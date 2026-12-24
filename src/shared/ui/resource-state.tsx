import { ActivityIndicator, View } from "react-native";

import { CircleAlert } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "./button";
import { Callout } from "./callout";

/**
 * First-load spinner and load errors for a useResource result. Renders nothing once data is
 * there and fine; a failed refresh over existing data shows the error with a retry.
 */
export function ResourceState({ loading, error, hasData, onRetry }: { loading: boolean; error?: string; hasData: boolean; onRetry: () => void }) {
  const { colors } = useTheme();
  if (loading && !hasData) {
    return (
      <View accessibilityLabel="Đang tải" className="items-center py-10">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!error) return null;
  return (
    <View className="gap-2.5">
      <Callout icon={CircleAlert} tone="danger" live>
        {error}
      </Callout>
      <Button label="Thử lại" variant="secondary" size="md" block={false} onPress={onRetry} />
    </View>
  );
}
