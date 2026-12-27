import { Image, type ImageStyle } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { useCallback } from "react";
import { Platform, type StyleProp } from "react-native";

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
export function coverBody(asset: ImagePickerAsset): FormData {
  const body = new FormData();
  if (Platform.OS === "web") {
    if (!asset.file) throw new Error("Chưa đọc được ảnh đã chọn. Hãy chọn lại.");
    body.append("file", asset.file);
  } else {
    // React Native's multipart implementation accepts a local URI descriptor.
    body.append("file", { uri: asset.uri, type: asset.mimeType ?? "image/jpeg", name: asset.mimeType === "image/png" ? "cover.png" : "cover.jpg" } as unknown as Blob);
  }
  return body;
}

/** Why a picked image cannot be the cover (the server takes JPG/PNG up to 5 MB). */
export function coverProblem(asset: ImagePickerAsset): string | undefined {
  if (!asset.fileSize || asset.fileSize > COVER_LIMIT) return "Chọn ảnh có kích thước xác định, tối đa 5 MB.";
  if (asset.mimeType && !["image/jpeg", "image/png"].includes(asset.mimeType)) return "Ảnh bìa cần là JPG hoặc PNG.";
}

type CoverTrip = Pick<Trip, "id" | "name" | "description" | "cover_image_available" | "export_revision">;

/**
 * The trip's private cover, fetched with the session (never a token in an image URL). Until it
 * loads, or when none is stored, a destination photo stands in.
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
        return readCover(profile, trip.id, revision, signal, async (sharedSignal) => {
          const blob = await api.trips.cover(trip.id, sharedSignal);
          if (blob.size < 1 || blob.size > COVER_LIMIT || !/^image\/(jpeg|png)$/.test(blob.type)) throw new Error("Ảnh bìa không hợp lệ.");
          return blobDataUrl(blob);
        });
      },
      [api, getSessionSnapshot, trip.id, revision],
    ),
    !!trip.cover_image_available,
  );
  return { source: stored.data ? { uri: stored.data } : photos[coverPhoto(trip)], stored: !!stored.data };
}

export function TripCoverImage({ trip, cover, style, label }: { trip: CoverTrip; cover: ReturnType<typeof useTripCover>; style: StyleProp<ImageStyle>; label?: string }) {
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
