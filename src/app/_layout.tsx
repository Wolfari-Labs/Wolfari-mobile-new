import "../../global.css";

import { BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, BeVietnamPro_800ExtraBold } from "@expo-google-fonts/be-vietnam-pro";
import { Fraunces_800ExtraBold } from "@expo-google-fonts/fraunces";
import { PatrickHand_400Regular } from "@expo-google-fonts/patrick-hand";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SessionProvider } from "@/features/auth/session/session-provider";
import { PushRegistration } from "@/features/notifications/push-registration";
import { BrandSplash } from "@/features/shell/brand-splash";
import { PageOpenerProvider, usePageOpener } from "@/features/shell/page-opener";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { ThemeProvider, useTheme } from "@/shared/theme/theme-provider";
import { Toaster } from "@/shared/ui/toast";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function AppStack() {
  const { scheme, colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const { flight } = usePageOpener();
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          // While an overlay covers the screen, the route changes unseen underneath.
          animation: reduceMotion || flight?.blocking ? "none" : "default",
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    BeVietnamPro_800ExtraBold,
    Fraunces_800ExtraBold,
    PatrickHand_400Regular,
  });
  const ready = loaded || !!error;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <SessionProvider>
            <PushRegistration />
            <PageOpenerProvider>
              <AppStack />
            </PageOpenerProvider>
            <Toaster />
            <BrandSplash />
          </SessionProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
