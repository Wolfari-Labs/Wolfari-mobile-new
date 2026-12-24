import { AuthGate } from "@/features/auth/session/auth-gate";
import CreateTripScreen from "@/features/trips/screens/create-trip-screen";

export default function CreateTripRoute() {
  return (
    <AuthGate>
      <CreateTripScreen />
    </AuthGate>
  );
}
