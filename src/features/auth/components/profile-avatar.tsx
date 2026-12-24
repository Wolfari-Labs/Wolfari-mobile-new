import { useCallback } from "react";

import { useApi } from "@/shared/api/use-api";
import { blobDataUrl } from "@/shared/files/private-file-model";
import { useResource } from "@/shared/hooks/use-resource";
import { Avatar } from "@/shared/ui";
import type { Profile } from "../types";

/** The signed-in person's avatar: private bytes read in memory (never a token in a URL). */
export function useProfileAvatar(profile: Profile | null) {
  const api = useApi();
  const avatar = profile?.avatar;
  const version = profile?.version;
  const userId = profile?.id;
  const resource = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const uri = await blobDataUrl(await api.account.avatar(signal));
        return { uri, userId, version };
      },
      [api, version, userId],
    ),
    !!avatar,
  );
  const current = resource.data?.userId === userId && resource.data?.version === version;
  return avatar && current ? resource.data?.uri : undefined;
}

export function ProfileAvatar({ profile, size = 40, ring = true }: { profile: Profile | null; size?: number; ring?: boolean }) {
  return <Avatar name={profile?.full_name || "?"} uri={useProfileAvatar(profile)} size={size} ring={ring} />;
}
