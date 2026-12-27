import { ActivityIndicator, Text } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/shared/theme/theme-provider";
import { cn } from "@/shared/ui/cn";
import { Press } from "@/shared/ui/press";

/** Google's "G", in its own colours as Google asks. */
function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <Path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </Svg>
  );
}

export function GoogleButton({ loading, disabled, onPress }: { loading: boolean; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const off = disabled || loading;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel="Tiếp tục với Google"
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      className={cn("self-stretch", off && "opacity-50")}
      face="min-h-[52px] flex-row items-center justify-center gap-2.5 rounded-full border border-input bg-surface px-6"
    >
      {loading ? <ActivityIndicator size="small" color={colors.foreground} /> : <GoogleMark />}
      <Text style={{ color: colors.foreground }} className="font-sans-semibold text-[16px]">
        Tiếp tục với Google
      </Text>
    </Press>
  );
}
