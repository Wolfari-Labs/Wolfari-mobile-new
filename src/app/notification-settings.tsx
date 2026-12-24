import { AuthGate } from "@/features/auth/session/auth-gate";
import NotificationPreferencesScreen from "@/features/notifications/preferences-screen";

export default function NotificationSettingsRoute() {
  return (
    <AuthGate>
      <NotificationPreferencesScreen />
    </AuthGate>
  );
}
