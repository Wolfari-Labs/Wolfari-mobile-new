import { Redirect } from "expo-router";
import { CloudOff } from "lucide-react-native";
import { Fragment, type PropsWithChildren } from "react";
import { ActivityIndicator, View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { Button, EmptyState, Wolfi } from "@/shared/ui";
import { useSession } from "./session-provider";

/** Shows children only with a signed-in profile; guests go to sign-in. */
export function AuthGate({ children }: PropsWithChildren) {
  const { status, profile, error, restore, clearLocalSession } = useSession();
  const { colors } = useTheme();
  if (status === "guest") return <Redirect href="/sign-in" />;
  if (status === "loading") {
    return (
      <View accessibilityLabel="Đang tải" className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (status !== "authenticated") {
    return (
      <View className="flex-1 justify-center bg-background px-6">
        <EmptyState
          icon={CloudOff}
          art={<Wolfi pose="sad" size={120} />}
          title="Chưa kết nối được Wolfari"
          body={error ?? "Kiểm tra mạng rồi thử lại."}
        >
          <Button label="Thử lại" onPress={() => void restore()} />
          <Button label="Đăng nhập lại" variant="ghost" onPress={() => void clearLocalSession()} />
        </EmptyState>
      </View>
    );
  }
  return <Fragment key={profile?.id}>{children}</Fragment>;
}
