import { Image, type ImageStyle } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { useCallback } from "react";
import { ActivityIndicator, Pressable, Text, View, type StyleProp } from "react-native";

import { useSession } from "@/features/auth/session/session-provider";
import { useApi } from "@/shared/api/use-api";
import { blobDataUrl } from "@/shared/files/private-file-model";
import { useResource } from "@/shared/hooks/use-resource";
import { photos } from "@/shared/ui/brand";
import { readCover } from "../model/cover-requests";
import { coverPhoto } from "../model/trip-display";
import type { Trip } from "../types";

export const COVER_LIMIT = 5 * 1024 * 1024;

/** Multipart body for POST /trips/:id/cover from an image-picker asset. */
export { pickedImageForm as coverBody } from "@/shared/files/upload-part";

/** Why a picked image cannot be the cover (the server takes JPG/PNG up to 5 MB). */
export function coverProblem(asset: ImagePickerAsset): string | undefined {
  if (!asset.fileSize || asset.fileSize > COVER_LIMIT) return "Chọn ảnh có kích thước xác định, tối đa 5 MB.";
  if (asset.mimeType && !["image/jpeg", "image/png"].includes(asset.mimeType)) return "Ảnh bìa cần là JPG hoặc PNG.";
}

type CoverTrip = Pick<Trip, "id" | "name" | "description" | "cover_image_available" | "export_revision">;

/**
 * A destination photo is only a default for trips that have no private cover.
 */
export function useTripCover(trip: CoverTrip) {
  const api = useApi();
  const { getSessionSnapshot } = useSession();
  const revision = trip.export_revision;
  const stored = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const { profile } = getSessionSnapshot();
        if (!profile) throw new Error("Chưa đăng nhập.");
        const uri = await readCover(profile, trip.id, revision, signal, async (sharedSignal) => {
          const blob = await api.trips.cover(trip.id, sharedSignal);
          if (blob.size < 1 || blob.size > COVER_LIMIT || !/^image\/(jpeg|png)$/.test(blob.type)) throw new Error("Ảnh bìa không hợp lệ.");
          return blobDataUrl(blob);
        });
        return { uri, id: trip.id, revision, userId: profile.id };
      },
      [api, getSessionSnapshot, trip.id, revision],
    ),
    !!trip.cover_image_available,
  );
  const current = stored.data?.id === trip.id && stored.data.revision === revision &&
    stored.data.userId === getSessionSnapshot().profile?.id && trip.cover_image_available ? stored.data : undefined;
  return {
    source: !trip.cover_image_available ? photos[coverPhoto(trip)] : current ? { uri: current.uri } : undefined,
    stored: !!current,
    error: stored.error,
    retry: stored.reload,
  };
}

export function TripCoverImage({ trip, cover, style, label }: { trip: CoverTrip; cover: ReturnType<typeof useTripCover>; style: StyleProp<ImageStyle>; label?: string }) {
  if (!cover.source) {
    return (
      <View style={style} className="items-center justify-center overflow-hidden bg-surface-muted">
        {cover.error ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Tải lại ảnh bìa" className="min-h-12 items-center justify-center" onPress={() => void cover.retry()}>
            <Text className="font-sans-semibold text-xs text-ink">Thử lại</Text>
          </Pressable>
        ) : <ActivityIndicator accessibilityLabel="Đang tải ảnh bìa" />}
      </View>
    );
  }
  return (
    <Image
      source={cover.source}
      style={style}
      contentFit="cover"
      transition={150}
      cachePolicy={cover.stored ? "none" : "memory-disk"}
      accessibilityLabel={label ?? `Ảnh bìa ${trip.name}`}
    />
  );
}

export function TripCover({ trip, style, label }: { trip: CoverTrip; style: StyleProp<ImageStyle>; label?: string }) {
  return <TripCoverImage trip={trip} cover={useTripCover(trip)} style={style} label={label} />;
}
