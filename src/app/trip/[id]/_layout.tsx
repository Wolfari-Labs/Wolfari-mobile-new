import { Stack, useLocalSearchParams } from "expo-router";

import { AuthGate } from "@/features/auth/session/auth-gate";
import { useSession } from "@/features/auth/session/session-provider";
import { PlaceSelectionProvider } from "@/features/trips/components/place-selection";
import { TripBarHost } from "@/features/trips/components/trip-navigation";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";

const SECTIONS = ["itinerary", "places", "fund", "tools"];

export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useSession();
  const { reduceMotion } = useAccessibilityPreferences();
  return (
    <AuthGate>
      {/* Keyed per person and trip, so a chosen search result never leaks into another trip. */}
      <PlaceSelectionProvider key={`${profile?.id}:${id}`}>
        <TripBarHost id={id}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="activity" options={{ presentation: "modal" }} />
            {/* Sections of the trip bar are siblings: they fade, and their blocks fly in. */}
            {SECTIONS.map((name) => (
              <Stack.Screen key={name} name={name} options={{ animation: reduceMotion ? "none" : "fade" }} />
            ))}
          </Stack>
        </TripBarHost>
      </PlaceSelectionProvider>
    </AuthGate>
  );
}
