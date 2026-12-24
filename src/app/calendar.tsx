import { AuthGate } from "@/features/auth/session/auth-gate";
import CalendarScreen from "@/features/calendar/calendar-screen";

export default function CalendarRoute() {
  return (
    <AuthGate>
      <CalendarScreen />
    </AuthGate>
  );
}
