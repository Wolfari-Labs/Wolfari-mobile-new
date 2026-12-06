import { Stack, useLocalSearchParams } from "expo-router";

import { AuthGate } from "@/features/auth/session/auth-gate";
import { useSession } from "@/features/auth/session/session-provider";
import { PlaceSelectionProvider } from "@/features/trips/components/place-selection";

export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useSession();
  return (
    <AuthGate>
      {/* Keyed per person and trip, so a chosen search result never leaks into another trip. */}
      <PlaceSelectionProvider key={`${profile?.id}:${id}`}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="activity" options={{ presentation: "modal" }} />
        </Stack>
      </PlaceSelectionProvider>
    </AuthGate>
  );
}
