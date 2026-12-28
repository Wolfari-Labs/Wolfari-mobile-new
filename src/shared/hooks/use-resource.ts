import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { errorMessage } from "@/shared/api/errors";

/**
 * Every focus gets fresh server data. Aborted/older requests cannot overwrite it. Set `stayRef.current`
 * before opening a page that leaves this one in sight: on the way back the data is then updated in
 * place instead of being cleared and loaded again.
 */
export function useResource<T>(loader: (signal: AbortSignal) => Promise<T>, enabled = true, stayRef?: { current: boolean }) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string>();
  const active = useRef<AbortController | null>(null);
  const background = useRef<AbortController | null>(null);
  const reloading = useRef(false);
  const loaded = useRef(false);
  const reload = useCallback(async () => {
    active.current?.abort();
    // A slower background read must not overwrite the data this reload returns.
    background.current?.abort();
    if (!enabled) { setData(undefined); setLoading(false); return; }
    const controller = new AbortController();
    active.current = controller;
    reloading.current = true;
    setLoading(true);
    setError(undefined);
    try {
      const value = await loader(controller.signal);
      if (!controller.signal.aborted) {
        loaded.current = true;
        setData(value);
      }
      return value;
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        reloading.current = false;
      }
    }
  }, [enabled, loader]);
  /**
   * Background update: keeps current data and loading state; a failure is ignored. True once fresh
   * data is shown. `restart` replaces a background read already on its way.
   */
  const refresh = useCallback(async (restart = false) => {
    if (!enabled || reloading.current || (background.current && !restart)) return false;
    background.current?.abort();
    const controller = new AbortController();
    background.current = controller;
    try {
      const value = await loader(controller.signal);
      if (controller.signal.aborted) return false;
      setData(value);
      setError(undefined);
      return true;
    } catch {
      // The next tick or a manual reload retries.
      return false;
    } finally {
      if (background.current === controller) background.current = null;
    }
  }, [enabled, loader]);
  useFocusEffect(useCallback(() => {
    const kept = !!stayRef?.current && loaded.current;
    if (stayRef) stayRef.current = false;
    if (kept) {
      setLoading(false);
      void refresh();
    } else {
      loaded.current = false;
      setData(undefined);
      void reload();
    }
    return () => {
      active.current?.abort();
      background.current?.abort();
      background.current = null;
      reloading.current = false;
    };
  }, [refresh, reload, stayRef]));
  return { data, setData, loading, error, reload, refresh };
}
