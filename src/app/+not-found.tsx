import { router, Stack } from "expo-router";
import { View } from "react-native";

import { Button, EmptyState, Screen } from "@/shared/ui";

/** Any link the app does not know (an old or mistyped deep link) lands here instead of a red box. */
export default function NotFoundRoute() {
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="mt-16">
        <EmptyState
          size="page"
          scene="lost"
          title="Không tìm thấy trang này"
          body="Liên kết có thể đã cũ hoặc bị gõ sai. Quay về trang đầu để tiếp tục chuyến đi."
        >
          <Button label="Về trang đầu" onPress={() => router.replace("/")} />
          {router.canGoBack() && <Button label="Quay lại" variant="ghost" onPress={() => router.back()} />}
        </EmptyState>
      </View>
    </Screen>
  );
}
