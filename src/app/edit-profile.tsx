import { AuthGate } from "@/features/auth/session/auth-gate";
import EditProfileScreen from "@/features/auth/screens/edit-profile-screen";

export default function EditProfileRoute() {
  return (
    <AuthGate>
      <EditProfileScreen />
    </AuthGate>
  );
}
