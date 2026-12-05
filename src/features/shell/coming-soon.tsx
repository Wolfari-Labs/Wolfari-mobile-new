import { router } from "expo-router";
import { Hammer } from "lucide-react-native";
import { View } from "react-native";

import { Button, EmptyState, Screen, TopBar, Wolfi } from "@/shared/ui";

/** Temporary page for routes whose new UI lands in a later phase. */
export function ComingSoon({ title, back = true }: { title: string; back?: boolean }) {
  return (
    <Screen>
      {back && <TopBar title={title} />}
      <View className="mt-10">
        <EmptyState icon={Hammer} art={<Wolfi pose="map" size={120} />} title={title} body="Màn hình này đang được làm lại theo giao diện mới.">
          {!back && <Button label="Về trang đầu" variant="secondary" onPress={() => router.replace("/")} />}
        </EmptyState>
      </View>
    </Screen>
  );
}
