import { AuthGate } from "@/features/auth/session/auth-gate";
import SessionsScreen from "@/features/auth/screens/sessions-screen";

export default function SessionsRoute() {
  return (
    <AuthGate>
      <SessionsScreen />
    </AuthGate>
  );
}
