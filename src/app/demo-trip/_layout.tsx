import { Stack } from "expo-router";

import { TripDemoProvider } from "@/features/trip-demo/provider";

export default function DemoTripLayout() {
  return (
    <TripDemoProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </TripDemoProvider>
  );
}
