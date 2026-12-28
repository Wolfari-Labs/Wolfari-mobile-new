import { Redirect } from "expo-router";

import { AuthGate } from "@/features/auth/session/auth-gate";
import { useSession } from "@/features/auth/session/session-provider";
import OnboardingScreen from "@/features/onboarding/onboarding-screen";

export default function IndexRoute() {
  const { status } = useSession();
  if (status === "guest") return <OnboardingScreen />;
  return <AuthGate><Redirect href="/(tabs)" /></AuthGate>;
}
