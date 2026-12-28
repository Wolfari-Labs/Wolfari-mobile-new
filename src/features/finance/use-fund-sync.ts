import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { createFundSync, type FundSyncView, type Refresh } from "./fund-sync";

export type Follow = ReturnType<typeof createFundSync>["follow"];

/** Runs the fund sync while this page is focused and the app is in the foreground. */
export function useFundSync(view: FundSyncView, everyMs = 5000) {
  const [sync] = useState(createFundSync);
  const latest = useRef(view);
  useEffect(() => { latest.current = view; });
  const allowed = view.allowed;
  useEffect(() => { if (!allowed) sync.pause(); }, [allowed, sync]);
  useFocusEffect(useCallback(() => {
    const run = () => { if (AppState.currentState === "active") void sync.tick(() => latest.current); };
    const timer = setInterval(run, everyMs);
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") run(); else sync.pause(); });
    return () => { clearInterval(timer); listener.remove(); sync.pause(); };
  }, [sync, everyMs]));
  return sync;
}

/** Reads a list again, in place, whenever the fund changed. */
export function useFollow(follow: Follow, refresh: Refresh) {
  useEffect(() => follow(refresh), [follow, refresh]);
}
