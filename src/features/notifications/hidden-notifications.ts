import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

const KEEP = 500;
const storageKey = (userId: string) => `wolfari.notifications.hidden.${userId}`;

/**
 * Notifications swept away on this device. The server can only mark them as read, so the list of
 * hidden ones lives here, per person. `undefined` until it has been read.
 */
export function useHiddenNotifications(userId: string | undefined) {
  const [hidden, setHidden] = useState<readonly string[]>();
  useEffect(() => {
    let mounted = true;
    const show = (ids: readonly string[]) => {
      if (mounted) setHidden(ids);
    };
    if (!userId) return;
    AsyncStorage.getItem(storageKey(userId))
      .then((saved) => {
        const ids: unknown = saved ? JSON.parse(saved) : [];
        show(Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []);
      })
      .catch(() => show([]));
    return () => {
      mounted = false;
    };
  }, [userId]);
  const change = useCallback(
    (update: (ids: readonly string[]) => readonly string[]) =>
      setHidden((ids) => {
        const next = update(ids ?? []).slice(-KEEP);
        if (userId) AsyncStorage.setItem(storageKey(userId), JSON.stringify(next)).catch(() => undefined);
        return next;
      }),
    [userId],
  );
  const hide = useCallback((id: string) => change((ids) => [...ids.filter((other) => other !== id), id]), [change]);
  const show = useCallback((id: string) => change((ids) => ids.filter((other) => other !== id)), [change]);
  return { hidden, hide, show };
}
