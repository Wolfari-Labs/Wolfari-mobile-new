import { useLocalSearchParams } from "expo-router";
import { useCallback } from "react";

import { useApi } from "@/shared/api/use-api";
import { useLiveVersion } from "@/shared/hooks/use-live-version";
import { useResource } from "@/shared/hooks/use-resource";

type Api = ReturnType<typeof useApi>;

const readTrip = async (api: Api, id: string, signal?: AbortSignal) => {
  const [trip, plan] = await Promise.all([api.trips.get(id, signal), api.trips.plan(id, signal)]);
  return { trip, plan };
};

/** A trip already on its way because its card was touched. Used once, by the page that opens. */
let primed: { api: Api; id: string; at: number; data: ReturnType<typeof readTrip> } | undefined;

export function primeTrip(api: Api, id: string) {
  const data = readTrip(api, id);
  data.catch(() => undefined); // The page reads again and shows the error itself.
  primed = { api, id, at: Date.now(), data };
}

/** The trip as the page before this one has it, so the next page can show it at once. */
export function handTrip(api: Api, id: string, data: Awaited<ReturnType<typeof readTrip>>) {
  primed = { api, id, at: Date.now(), data: Promise.resolve(data) };
}

function takePrimed(api: Api, id: string) {
  const ready = primed;
  primed = undefined;
  return ready && ready.api === api && ready.id === id && Date.now() - ready.at < 5000 ? ready.data : undefined;
}

/**
 * `paused` stops background refresh while another editor on the screen owns the plan. `stayRef`: see
 * `useResource`.
 */
export function useTrip(paused = false, stayRef?: { current: boolean }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const resource = useResource(useCallback(async (signal: AbortSignal) => {
    if (!id || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) throw new Error("Liên kết chuyến đi không hợp lệ.");
    const early = await takePrimed(api, id)?.catch(() => undefined);
    return early ?? readTrip(api, id, signal);
  }, [api, id]), true, stayRef);
  const refresh = resource.refresh;
  useLiveVersion({
    known: resource.data?.plan.plan_version,
    probe: async (signal) => (await api.trips.plan(id, signal)).plan_version,
    onChange: () => { void refresh(); },
    enabled: !paused && !resource.loading,
    intervalMs: 8000,
  });
  return { ...resource, api, id };
}
