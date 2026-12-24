import { Image } from "expo-image";
import { useCallback, useState } from "react";
import { ActivityIndicator, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";

import { blobDataUrl } from "@/shared/files/private-file-model";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { IconButton, Text } from "@/shared/ui";
import type { useTrip } from "../hooks/use-trip";

/** A dress code's private reference photo (≤ 2 MB JPEG), loaded with the session; tap to enlarge. */
export function DressReferenceImage({ api, tripId, dressCodeId, label }: { api: ReturnType<typeof useTrip>["api"]; tripId: string; dressCodeId: string; label: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [zoomed, setZoomed] = useState(false);
  const resource = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const blob = await api.trips.dressCodeImage(tripId, dressCodeId, signal);
        if (blob.type !== "image/jpeg" || blob.size < 1 || blob.size > 2 * 1024 * 1024) throw Error("Ảnh tham khảo không hợp lệ.");
        return blobDataUrl(blob);
      },
      [api, tripId, dressCodeId],
    ),
  );
  if (!resource.data)
    return (
      <View className="h-40 items-center justify-center rounded-lg bg-surface-muted">
        {resource.error ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Tải lại ảnh tham khảo ${label}`} onPress={() => void resource.reload()}>
            <Text size="sm" tone="primary" weight="semibold">
              Chưa tải được ảnh · Thử lại
            </Text>
          </Pressable>
        ) : (
          <ActivityIndicator color={colors.primary} />
        )}
      </View>
    );
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xem ảnh tham khảo ${label}`} onPress={() => setZoomed(true)} className="h-40 overflow-hidden rounded-lg active:opacity-85">
        <Image source={{ uri: resource.data }} contentFit="cover" cachePolicy="none" style={{ width: "100%", height: "100%" }} accessibilityLabel={`Ảnh tham khảo ${label}`} />
      </Pressable>
      <Modal visible={zoomed} transparent animationType="fade" onRequestClose={() => setZoomed(false)} statusBarTranslucent>
        <View className="flex-1 bg-black">
          <Image source={{ uri: resource.data }} contentFit="contain" cachePolicy="none" style={{ flex: 1 }} accessibilityLabel={`${label}, ảnh phóng to`} />
          <View style={{ top: insets.top + 12 }} className="absolute right-4">
            <IconButton icon={X} label="Đóng ảnh" onPress={() => setZoomed(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}
