import { Redirect } from "expo-router";

import { useSession } from "@/features/auth/session/session-provider";
import OnboardingScreen from "@/features/onboarding/onboarding-screen";

export default function IndexRoute() {
  const { status } = useSession();
  return status === "authenticated" ? <Redirect href="/(tabs)" /> : <OnboardingScreen />;
}
