import { router, type Href } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import { IconButton } from "@/shared/ui";

/** Back arrow at the top of an auth page; falls back to a route, or runs `onFallback`, when there is no history. */
export function AuthBack({ fallback = "/", onFallback }: { fallback?: Href; onFallback?: () => void }) {
  return (
    <IconButton
      icon={ChevronLeft}
      label="Quay lại"
      className="self-start"
      onPress={() => (router.canGoBack() ? router.back() : onFallback ? onFallback() : router.replace(fallback))}
    />
  );
}

/** "──── hoặc ────" */
export function OrLine() {
  return (
    <View className="flex-row items-center gap-3" accessible={false}>
      <View className="h-px flex-1 bg-border" />
      <Text className="font-sans text-[13px] text-muted-foreground">hoặc</Text>
      <View className="h-px flex-1 bg-border" />
    </View>
  );
}

/** "Đã có tài khoản? Đăng nhập" with a 44px target on the link. */
export function PromptLink({ question, action, onPress, disabled }: { question: string; action: string; onPress: () => void; disabled?: boolean }) {
  return (
    <View className="flex-row flex-wrap items-center justify-center gap-1.5">
      <Text className="font-sans text-[15px] text-muted-foreground">{question}</Text>
      <Pressable accessibilityRole="link" disabled={disabled} onPress={onPress} hitSlop={10} className="min-h-11 justify-center active:opacity-70">
        <Text className="font-sans-bold text-[15px] text-primary">{action}</Text>
      </Pressable>
    </View>
  );
}
