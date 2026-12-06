import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/shared/theme/theme-provider";
import { shadowPop } from "@/shared/theme/tokens";
import { IconButton } from "./button";
import { Heading, Text } from "./text";

/** Bottom sheet — the mobile counterpart of the web Dialog. Footer stays pinned above the home bar. */
export function Sheet({ open, onClose, title, description, children, footer }: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={theme.vars} className="flex-1 justify-end">
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} className="absolute inset-0 bg-black/50" />
        <View style={[shadowPop, { maxHeight: "92%" }]} className="rounded-t-[28px] bg-surface">
          <View className="items-center pt-2.5">
            <View className="h-[5px] w-10 rounded-full bg-surface-sunken" />
          </View>
          <View className="flex-row items-start gap-3 px-5 pt-3">
            <View className="flex-1 gap-1">
              <Heading level={2}>{title}</Heading>
              {description && <Text size="sm" tone="muted">{description}</Text>}
            </View>
            <IconButton icon={X} label="Đóng" size={36} onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
            {children}
          </ScrollView>
          {footer && (
            <View style={{ paddingBottom: insets.bottom + 16 }} className="gap-2.5 border-t border-border px-5 pt-4">
              {footer}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
