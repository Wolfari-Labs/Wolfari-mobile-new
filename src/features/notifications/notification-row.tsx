import { CheckCheck } from "lucide-react-native";
import { useEffect, useMemo, useRef, type ComponentRef, type Ref } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { mix, part } from "@/features/shell/model/page-flight";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { BrandIcon } from "@/shared/ui";
import { Trash2 } from "@/shared/ui/brand-lucide";
import type { AppNotification } from "./api";
import { notificationLook, notificationTime } from "./notification-display";

const TILES = { sun: "sunSoft", accent: "accentSoft", info: "infoSoft", primary: "primarySoft" } as const;
/** How far to sweep: right to read, left to hide. */
const READ_AT = 84;
const HIDE_AT = 104;
const GAP = 8;
const SPRING = { stiffness: 190, damping: 19, mass: 1 };
/** Fixed, as they carry white text in both themes. */
const READ_COLOR = "#0c7560";
const HIDE_COLOR = "#b4391f";

/** One notification: tap to open, sweep right to mark as read, sweep left to hide. */
export function NotificationRow({ item, unread, disabled, returning, rowRef, onPress, onRead, onHide }: {
  item: AppNotification;
  unread: boolean;
  disabled: boolean;
  /** Just brought back by "Hoàn tác": it slides in from where it left. */
  returning: boolean;
  rowRef: Ref<ComponentRef<typeof View>>;
  onPress: () => void;
  onRead: () => void;
  onHide: () => void;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { reduceMotion } = useAccessibilityPreferences();
  const { icon, tone } = notificationLook(item.type);
  const body = item.type === "TRIP_INVITATION" ? "Mở để xem lời mời đang chờ và trả lời." : item.body;
  const x = useSharedValue(returning ? -width : 0);
  const height = useSharedValue(0);
  /** 1: in the list, 0: its place has closed up. */
  const room = useSharedValue(1);
  const swept = useRef(false);

  useEffect(() => {
    if (returning) x.set(withSpring(0, SPRING));
  }, [returning, x]);

  const latest = useRef({ onRead, onHide });
  useEffect(() => {
    latest.current = { onRead, onHide };
  }, [onRead, onHide]);

  // RNGH registers these callbacks during render, but only invokes them for events.
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    const started = () => {
      swept.current = true;
    };
    // A browser still reports a click on the row when the pointer lifts.
    const ended = () => setTimeout(() => (swept.current = false), 60);
    const read = () => latest.current.onRead();
    const hide = () => latest.current.onHide();
    return Gesture.Pan()
      .enabled(!disabled)
      .maxPointers(1)
      .activeOffsetX([-14, 14])
      .failOffsetY([-12, 12])
      .onStart(() => {
        scheduleOnRN(started);
      })
      .onUpdate((event) => {
        // Nothing to mark on a read one: it only gives a little.
        x.set(event.translationX > 0 && !unread ? event.translationX * 0.2 : event.translationX);
      })
      .onEnd((event, success) => {
        if (success && event.translationX < -HIDE_AT) {
          const quick = { duration: reduceMotion ? 0 : 200 };
          x.set(
            withTiming(-width, quick, () => {
              room.set(
                withTiming(0, quick, () => {
                  scheduleOnRN(hide);
                }),
              );
            }),
          );
          return;
        }
        if (success && unread && event.translationX > READ_AT) scheduleOnRN(read);
        x.set(reduceMotion ? withTiming(0, { duration: 0 }) : withSpring(0, SPRING));
      })
      .onFinalize(() => {
        scheduleOnRN(ended);
      });
  }, [disabled, reduceMotion, room, unread, width, x]);
  /* eslint-enable react-hooks/refs */

  const place = useAnimatedStyle(() => {
    const open = room.get();
    return open >= 1 ? { height: "auto", marginBottom: GAP } : { height: height.get() * open, marginBottom: GAP * open };
  });
  const card = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { rotate: `${x.get() * 0.008}deg` }] }));
  const under = useAnimatedStyle(() => ({ opacity: Math.abs(x.get()) > 1 ? 1 : 0, backgroundColor: x.get() > 0 ? READ_COLOR : HIDE_COLOR }));
  const readLabel = useAnimatedStyle(() => ({ opacity: x.get() > 1 ? 1 : 0, transform: [{ scale: mix(0.7, 1.1, part(x.get(), 20, 90)) }] }));
  const hideLabel = useAnimatedStyle(() => ({ opacity: x.get() < -1 ? 1 : 0, transform: [{ scale: mix(0.7, 1.1, part(-x.get(), 20, 90)) }] }));
  const fade = { duration: reduceMotion ? 0 : 400 };
  const tint = useAnimatedStyle(() => ({ opacity: withTiming(unread ? 0.5 : 0, fade) }));
  const dot = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(unread ? 0 : 16, fade) }, { scale: withTiming(unread ? 1 : 0, fade) }] }));

  return (
    <Animated.View style={[{ overflow: "visible" }, place]}>
      <View ref={rowRef} collapsable={false} onLayout={(event) => height.set(event.nativeEvent.layout.height)}>
        <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={[styles.under, under]}>
          <Animated.View style={[styles.label, readLabel]}>
            <CheckCheck size={20} color="#fff" strokeWidth={2.4} />
            <Text className="font-sans-extrabold text-[13px] text-white">Đã đọc</Text>
          </Animated.View>
          <Animated.View style={[styles.label, hideLabel]}>
            <Text className="font-sans-extrabold text-[13px] text-white">Ẩn</Text>
            <Trash2 size={19} color="#fff" strokeWidth={2.2} />
          </Animated.View>
        </Animated.View>
        <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
          <Animated.View collapsable={false} style={card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.title, body, notificationTime(item.created_at), unread ? "chưa đọc" : undefined].filter(Boolean).join(", ")}
              accessibilityActions={[...(unread ? [{ name: "read", label: "Đánh dấu đã đọc" }] : []), { name: "hide", label: "Ẩn thông báo" }]}
              onAccessibilityAction={(event) => (event.nativeEvent.actionName === "read" ? onRead() : onHide())}
              disabled={disabled}
              onPress={() => {
                if (!swept.current) onPress();
              }}
              className="flex-row gap-3 overflow-hidden rounded-[20px] border border-border bg-surface px-3.5 py-3 active:bg-surface-muted"
            >
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.primarySoft }, tint]} />
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors[TILES[tone]] }} className="items-center justify-center">
                <BrandIcon name={icon} size={28} />
              </View>
              <View className="flex-1 gap-1">
                <Text className="font-sans-bold text-[14px] leading-[20px] text-foreground">{item.title}</Text>
                {!!body && <Text className="font-sans text-[14px] leading-[20px] text-foreground">{body}</Text>}
                <Text className="font-sans text-[12px] text-muted-foreground">{notificationTime(item.created_at)}</Text>
              </View>
              <Animated.View style={[{ marginTop: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }, dot]} />
            </Pressable>
          </Animated.View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  under: { ...StyleSheet.absoluteFill, borderRadius: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20 },
  label: { flexDirection: "row", alignItems: "center", gap: 7 },
});
