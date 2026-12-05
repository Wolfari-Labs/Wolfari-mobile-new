import { Image, type ImageStyle } from "expo-image";
import { useCallback } from "react";
import type { StyleProp } from "react-native";

import { useApi } from "@/shared/api/use-api";
import { blobDataUrl } from "@/shared/files/private-file-model";
import { useResource } from "@/shared/hooks/use-resource";
import { photos } from "@/shared/ui/brand";
import { coverPhoto } from "../model/trip-display";
import type { Trip } from "../types";

type CoverTrip = Pick<Trip, "id" | "name" | "description" | "cover_image_available" | "export_revision">;

/**
 * The trip's private cover, fetched with the session (never a token in an image URL). Until it
 * loads, or when none is stored, a destination photo stands in.
 */
export function TripCover({ trip, style, label }: { trip: CoverTrip; style: StyleProp<ImageStyle>; label?: string }) {
  const api = useApi();
  const revision = trip.export_revision;
  const stored = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        void revision; // A replaced cover bumps export_revision; refetch then.
        const blob = await api.trips.cover(trip.id, signal);
        if (blob.size < 1 || blob.size > 5 * 1024 * 1024 || !/^image\/(jpeg|png)$/.test(blob.type)) throw new Error("Ảnh bìa không hợp lệ.");
        return blobDataUrl(blob);
      },
      [api, trip.id, revision],
    ),
    !!trip.cover_image_available,
  );
  return (
    <Image
      source={stored.data ? { uri: stored.data } : photos[coverPhoto(trip)]}
      style={style}
      contentFit="cover"
      transition={150}
      cachePolicy={stored.data ? "none" : "memory-disk"}
      accessibilityLabel={label ?? `Ảnh bìa ${trip.name}`}
    />
  );
}
