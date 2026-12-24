import type { ReactNode } from "react";
import { View } from "react-native";

import { ResourceState, Screen, TopBar, useTabArrival, whenLoaded } from "@/shared/ui";
import type { useTrip } from "../hooks/use-trip";
import type { Plan, Trip } from "../types";
import { TripHeader } from "./trip-header";
import { sectionOrder, TRIP_BAR_SPACE, TripTabBar, type TripSection } from "./trip-navigation";

/**
 * One section of the trip workspace: the trip header on top, the floating trip bar below, and
 * the shared loading / error state until the trip and its plan arrive.
 */
export function TripPage({
  resource,
  section,
  ready = true,
  gap = 16,
  scrollEnabled,
  footer,
  onRefresh,
  children,
}: {
  resource: ReturnType<typeof useTrip>;
  section: TripSection;
  /** False while the section still loads its own data: its blocks fly in once it is there. */
  ready?: boolean;
  gap?: number;
  scrollEnabled?: boolean;
  /** A pinned action bar (edit modes); it replaces the trip bar while shown. */
  footer?: ReactNode;
  /** Pull to refresh for the section: defaults to reading the trip again. */
  onRefresh?: () => void;
  children: (data: { trip: Trip; plan: Plan }) => ReactNode;
}) {
  const { data } = resource;
  const arrival = whenLoaded(useTabArrival(sectionOrder(section), !!data && ready));
  return (
    <View className="flex-1 bg-background">
      <Screen
        gap={gap}
        arrival={arrival}
        bottomInset={footer ? 0 : TRIP_BAR_SPACE}
        footer={footer}
        scrollEnabled={scrollEnabled}
        refreshing={!footer && resource.loading && !!data}
        onRefresh={footer ? undefined : onRefresh ?? (() => void resource.reload())}
      >
        {data ? <TripHeader trip={data.trip} plan={data.plan} /> : <TopBar title="Chuyến đi" />}
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!data} onRetry={() => void resource.reload()} />
        {data && children(data)}
      </Screen>
      <TripTabBar visible={data ? !footer : resource.loading ? null : false} />
    </View>
  );
}
