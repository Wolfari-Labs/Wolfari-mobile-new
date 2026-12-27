import { X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/shared/theme/theme-provider";
import { radii, shadowPop } from "@/shared/theme/tokens";
import { IconButton } from "./button";
import { dragSheet, SHEET_SPRING, sheetCloses, sheetLeaveMs } from "./sheet-motion";
import { Heading, Text } from "./text";

type SheetProps = {
  open: boolean;
  /** May refuse, e.g. while saving: the sheet then comes back up. */
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
};

/**
 * Bottom sheet — the mobile counterpart of the web Dialog. Footer stays pinned above the home bar.
 * The backdrop fades where it is while the sheet slides; pulling the sheet down by its top closes it.
 */
export function Sheet(props: SheetProps) {
  // Android's back button leaves the same way as the X.
  const leave = useRef<() => void>(undefined);
  return (
    <Modal visible={props.open} transparent animationType="fade" onRequestClose={() => leave.current?.()} statusBarTranslucent>
      <SheetBody {...props} leaveRef={leave} />
    </Modal>
  );
}

function SheetBody({ open, onClose, title, description, children, footer, leaveRef }: SheetProps & { leaveRef: { current: (() => void) | undefined } }) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { colors } = theme;
  const screen = useWindowDimensions().height;
  const at = useSharedValue(0);
  const from = useSharedValue(1);
  const held = useSharedValue(0);
  /** A finger has it and has not let go yet. */
  const grabbed = useSharedValue(false);
  const height = useSharedValue(screen);
  const measured = useRef(false);
  const leaving = useRef(false);
  /** Counts the times the sheet went down on its own and asked to be closed. */
  const [asked, setAsked] = useState(0);

  const rise = useCallback(() => {
    leaving.current = false;
    at.set(withSpring(1, SHEET_SPRING));
  }, [at]);

  // Opened again, or still open after asking to close: up it comes.
  useEffect(() => {
    if (open && measured.current) rise();
  }, [open, asked, rise]);

  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const gone = useCallback(() => {
    close.current();
    setAsked((count) => count + 1);
  }, []);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    at.set(withTiming(0, { duration: sheetLeaveMs(1, 0, 1), easing: Easing.out(Easing.quad) }, (finished) => {
      if (finished) scheduleOnRN(gone);
    }));
  }, [at, gone]);
  useEffect(() => {
    leaveRef.current = leave;
  }, [leave, leaveRef]);

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    const setLeaving = (value: boolean) => {
      leaving.current = value;
    };
    return Gesture.Pan()
      .maxPointers(1)
      .activeOffsetY([-8, 8])
      .failOffsetX([-16, 16])
      .onStart(() => {
        cancelAnimation(at);
        from.set(at.get());
        grabbed.set(true);
        held.set(withTiming(1, { duration: 120 }));
        scheduleOnRN(setLeaving, true);
      })
      .onUpdate((event) => {
        at.set(dragSheet(from.get(), event.translationY, height.get()));
      })
      .onEnd((event, success) => {
        if (!success) return;
        const speed = event.velocityY;
        if (sheetCloses(at.get(), speed)) {
          at.set(withTiming(0, { duration: sheetLeaveMs(at.get(), speed, height.get()), easing: Easing.out(Easing.quad) }, (finished) => {
            if (finished) scheduleOnRN(gone);
          }));
        } else {
          at.set(withSpring(1, { ...SHEET_SPRING, velocity: -speed / height.get() }));
          scheduleOnRN(setLeaving, false);
        }
      })
      .onFinalize((_event, success) => {
        held.set(withTiming(0, { duration: 160 }));
        // Taken over by the system halfway down, e.g. by a notification being pulled open.
        if (!success && at.get() < 1 && grabbed.get()) {
          at.set(withSpring(1, SHEET_SPRING));
          scheduleOnRN(setLeaving, false);
        }
        grabbed.set(false);
      });
  }, [at, from, gone, height, held, grabbed]);
  /* eslint-enable react-hooks/refs */

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - at.get()) * height.get() }] }));
  const dim = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, at.get())) }));
  const grip = useAnimatedStyle(() => ({ opacity: held.get() }));

  return (
    // A native Modal is a window of its own, where gestures need their own root.
    <GestureHandlerRootView style={styles.fill}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={theme.vars} className="flex-1 justify-end">
        <Animated.View style={[StyleSheet.absoluteFill, dim]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={leave} className="flex-1 bg-black/50" />
        </Animated.View>
        <Animated.View
          onLayout={(event) => {
            height.set(event.nativeEvent.layout.height);
            if (measured.current) return;
            measured.current = true;
            rise();
          }}
          style={[shadowPop, styles.sheet, { backgroundColor: colors.surface }, slide]}
        >
          <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
            <View collapsable={false}>
              <View className="items-center pt-2.5">
                <View className="h-[5px] w-10 overflow-hidden rounded-full bg-surface-sunken">
                  <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mutedForeground }, grip]} />
                </View>
              </View>
              <View className="flex-row items-start gap-3 px-5 pt-3">
                <View className="flex-1 gap-1">
                  <Heading level={2}>{title}</Heading>
                  {description && <Text size="sm" tone="muted">{description}</Text>}
                </View>
                <IconButton icon={X} label="Đóng" size={36} onPress={leave} />
              </View>
            </View>
          </GestureDetector>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
            {children}
          </ScrollView>
          {footer && (
            <View style={{ paddingBottom: insets.bottom + 16 }} className="gap-2.5 border-t border-border px-5 pt-4">
              {footer}
            </View>
          )}
          {/* Shows under the sheet when it is pulled, or springs, past its full height. */}
          <View pointerEvents="none" style={[styles.under, { backgroundColor: colors.surface }]} />
        </Animated.View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { maxHeight: "92%", borderTopLeftRadius: radii.spotlight, borderTopRightRadius: radii.spotlight },
  under: { position: "absolute", left: 0, right: 0, top: "100%", height: 120 },
});
