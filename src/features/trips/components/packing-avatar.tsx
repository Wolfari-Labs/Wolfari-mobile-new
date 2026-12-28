import { Image } from "expo-image";
import { useCallback } from "react";
import { View } from "react-native";

import { useSession } from "@/features/auth/session/session-provider";
import { useApi } from "@/shared/api/use-api";
import { blobDataUrl } from "@/shared/files/private-file-model";
import { useResource } from "@/shared/hooks/use-resource";
import { Avatar } from "@/shared/ui";
import { readCover as shareImageRequest } from "../model/cover-requests";
import type { Membership } from "../types";

/** Keep initials visible while the private thumbnail loads or if it is unavailable. */
export function PackingAvatar({ member, name }: { member?: Membership; name: string }) {
  const api = useApi();
  const { profile } = useSession();
  const trip = member?.trip_id;
  const id = member?.id;
  const version = member?.avatar_version;
  const photo = useResource(
    useCallback(async (signal: AbortSignal) => {
      if (!profile || !trip || !id || !version) return;
      const uri = await shareImageRequest(profile, `avatar/${trip}/${id}`, version, signal, async (shared) => {
        const blob = await api.trips.memberAvatar(trip, id, shared);
        if (blob.type !== "image/webp" || !blob.size || blob.size > 64 * 1024) throw Error("Ảnh không hợp lệ.");
        return blobDataUrl(blob);
      });
      return { uri, trip, id, version, viewer: profile.id };
    }, [api, profile, trip, id, version]),
    !!version && !member?.left_at,
  ).data;
  const current = photo && photo.viewer === profile?.id && photo.trip === trip && photo.id === id && photo.version === version && !member?.left_at;
  return (
    <View aria-hidden>
      <Avatar name={name} size={32} ring={false} />
      {current && <Image source={{ uri: photo.uri }} cachePolicy="none" style={{ position: "absolute", width: 32, height: 32, borderRadius: 16 }} />}
    </View>
  );
}
