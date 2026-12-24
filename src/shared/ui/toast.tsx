import { LinearGradient } from "expo-linear-gradient";
import { Check, X } from "lucide-react-native";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { shadowPop, type Palette } from "@/shared/theme/tokens";
import { BrandIcon, type BrandIconName } from "./brand-icon";
import { stackPlaces, type StackPlace } from "./toast-stack";

/**
 * Floating messages (web-new toaster). One host sits in the root layout, so a message survives
 * navigation; newest in front, at most three. A card has a tone, an optional action and a ring that
 * empties as its time runs out; a pill is a small confirmation for quick actions such as copying.
 */
type Tone = "success" | "error" | "warning" | "info" | "loading";
type ToastOptions = {
  /** Headline; the message then becomes the line under it. */
  title?: string;
  action?: { label: string; onPress: () => void };
  duration?: number;
  /** Turns this toast, such as a loading one, into the new message. */
  replace?: number;
};
type ToastItem = Omit<ToastOptions, "replace"> & { id: number; revision: number; message: string; tone: Tone; pill?: boolean; leaving?: boolean };

const MAX = 3;
const LEAVE_MS = 200;
const listeners = new Set<() => void>();
let items: ToastItem[] = [];
let nextId = 1;
const set = (next: ToastItem[]) => {
  items = next;
  listeners.forEach((listener) => listener());
};

function show(tone: Tone, message: string, { replace, ...options }: ToastOptions = {}, pill = false) {
  const old = items.find((item) => item.id === replace && !item.leaving);
  const item = { ...options, id: old?.id ?? nextId++, revision: (old?.revision ?? 0) + 1, message, tone, pill };
  set(old ? items.map((other) => (other === old ? item : other)) : [item, ...items].slice(0, MAX));
  AccessibilityInfo.announceForAccessibility([options.title, message].filter(Boolean).join(". "));
  return item.id;
}
const remove = (id: number) => set(items.filter((item) => item.id !== id));
/** Lets the toast leave the screen, then drops it. */
function dismiss(id: number) {
  if (!items.some((item) => item.id === id && !item.leaving)) return;
  set(items.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
  setTimeout(() => remove(id), LEAVE_MS);
}

export const toast = {
  success: (message: string, options?: ToastOptions) => show("success", message, options),
  error: (message: string, options?: ToastOptions) => show("error", message, options),
  warning: (message: string, options?: ToastOptions) => show("warning", message, options),
  info: (message: string, options?: ToastOptions) => show("info", message, options),
  /** Stays until it is dismissed or replaced, by the id this returns. */
  loading: (message: string, options?: Omit<ToastOptions, "action" | "duration">) => show("loading", message, options),
  /** Small dark confirmation for a quick action. */
  pill: (message: string, options?: Omit<ToastOptions, "title">) => show("success", message, options, true),
  dismiss,
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = () => items;

function durationOf({ tone, duration }: ToastItem) {
  if (tone === "loading") return undefined;
  return duration ?? (tone === "error" ? 8000 : 5000);
}

const LOOK: Record<Tone, { icon: BrandIconName; tint: keyof Palette; deep: keyof Palette; soft: keyof Palette }> = {
  success: { icon: "success", tint: "success", deep: "success", soft: "successSoft" },
  error: { icon: "error", tint: "danger", deep: "danger", soft: "dangerSoft" },
  warning: { icon: "warning", tint: "sun", deep: "sunSoftForeground", soft: "sunSoft" },
  info: { icon: "info", tint: "info", deep: "info", soft: "infoSoft" },
  loading: { icon: "sync", tint: "info", deep: "info", soft: "infoSoft" },
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const RING = 2 * Math.PI * 15;

/** Thin ring around the close button that empties as the toast runs out of time. */
function CountdownRing({ duration, color }: { duration: number; color: string }) {
  const { colors } = useTheme();
  const spent = useSharedValue(0);
  useEffect(() => {
    spent.set(withTiming(1, { duration, easing: Easing.linear }));
    return () => cancelAnimation(spent);
  }, [duration, spent]);
  const left = useAnimatedProps(() => ({ strokeDashoffset: RING * spent.get() }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: "-90deg" }] }]}>
      <Svg width={36} height={36} viewBox="0 0 36 36">
        <Circle cx={18} cy={18} r={15} fill="none" stroke={colors.border} strokeWidth={2.5} />
        <AnimatedCircle animatedProps={left} cx={18} cy={18} r={15} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={`${RING} ${RING}`} />
      </Svg>
    </View>
  );
}

function ToneIcon({ tone, still }: { tone: Tone; still: boolean }) {
  const { colors } = useTheme();
  const look = LOOK[tone];
  const pop = useSharedValue(still ? 1 : 0.3);
  const turn = useSharedValue(0);
  useEffect(() => {
    if (still) pop.set(1);
    else pop.set(withDelay(100, withSpring(1, { stiffness: 260, damping: 14 })));
  }, [pop, still]);
  useEffect(() => {
    if (still || tone !== "loading") return;
    turn.set(withRepeat(withTiming(360, { duration: 1600, easing: Easing.linear }), -1));
    return () => {
      cancelAnimation(turn);
      turn.set(0);
    };
  }, [still, tone, turn]);
  const popped = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={[styles.tile, { backgroundColor: colors[look.soft], borderColor: `${colors[look.tint]}26` }, popped]}>
      <Animated.View style={turned}>
        <BrandIcon name={look.icon} />
      </Animated.View>
    </Animated.View>
  );
}

function CloseButton({ item, color, ring }: { item: ToastItem; color: string; ring?: string }) {
  const duration = durationOf(item);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Đóng thông báo" hitSlop={6} onPress={() => dismiss(item.id)} className="h-9 w-9 items-center justify-center rounded-full active:opacity-60">
      {ring && duration && <CountdownRing key={item.revision} duration={duration} color={ring} />}
      <X size={14} color={color} strokeWidth={2.4} />
    </Pressable>
  );
}

/** Runs the action once: the toast is gone from then on. */
function act(item: ToastItem) {
  dismiss(item.id);
  item.action?.onPress();
}

function Pill({ item }: { item: ToastItem }) {
  const { scheme } = useTheme();
  const dark = scheme === "dark";
  const ink = dark ? "#0f3a45" : "#ffffff";
  return (
    <View style={[styles.pill, { backgroundColor: dark ? "#e6f7f6" : "#0f3a45" }]}>
      <View style={styles.tick}>
        <Check size={14} color="#fff" strokeWidth={3} />
      </View>
      <Text style={{ color: ink, flexShrink: 1 }} className="font-sans-bold text-[14px] leading-[20px]">{item.message.replace(/\.$/, "")}</Text>
      {item.action ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => act(item)} style={{ backgroundColor: `${ink}1f` }} className="h-[30px] justify-center rounded-full px-3 active:opacity-60">
          <Text style={{ color: dark ? "#0b6763" : "#5fe0de" }} className="font-sans-extrabold text-[13px]">{item.action.label}</Text>
        </Pressable>
      ) : (
        <CloseButton item={item} color={`${ink}b3`} />
      )}
    </View>
  );
}

function Card({ item, still, more, onExpand }: { item: ToastItem; still: boolean; more: number; onExpand: () => void }) {
  const { colors } = useTheme();
  const { tint, deep } = LOOK[item.tone];
  const title = item.title ?? item.message.replace(/\.$/, "");
  return (
    <View className="flex-row items-center gap-3 p-3">
      <LinearGradient
        pointerEvents="none"
        colors={[`${colors[tint]}1a`, `${colors[tint]}00`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.42, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      <ToneIcon key={item.tone} tone={item.tone} still={still} />
      {/* Wraps the action under the words when they do not fit side by side. */}
      <View style={{ flex: 1 }} className="flex-row flex-wrap items-center gap-x-3 gap-y-2">
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150 }} className="gap-0.5">
          <Text className="font-sans-extrabold text-[15px] leading-[21px] text-ink">{title}</Text>
          {!!item.title && <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">{item.message}</Text>}
        </View>
        {more > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Xem thêm ${more} thông báo`} hitSlop={10} onPress={onExpand} className="h-[26px] justify-center rounded-full bg-surface-muted px-2.5 active:opacity-60">
            <Text className="font-sans-extrabold text-[12px] text-muted-foreground">{`+${more} khác`}</Text>
          </Pressable>
        )}
        {item.action && (
          <Pressable accessibilityRole="button" hitSlop={6} onPress={() => act(item)} style={{ backgroundColor: `${colors[deep]}1a` }} className="h-8 justify-center rounded-[10px] px-3 active:opacity-60">
            <Text style={{ color: colors[deep] }} className="font-sans-extrabold text-[13px]">{item.action.label}</Text>
          </Pressable>
        )}
      </View>
      <CloseButton item={item} color={colors.mutedForeground} ring={still ? undefined : colors[tint]} />
    </View>
  );
}

const SPRING = { stiffness: 240, damping: 24, mass: 1 };

function Toast({ item, place, index, more, expanded, onExpand, onHeight }: {
  item: ToastItem;
  place: StackPlace;
  index: number;
  more: number;
  expanded: boolean;
  onExpand: () => void;
  onHeight: (id: number, height: number) => void;
}) {
  const { colors } = useTheme();
  const { reduceMotion: still } = useAccessibilityPreferences();
  const { id, leaving, pill, tone } = item;
  const duration = durationOf(item);
  // Opening the pile starts the clocks again, so there is time to read every message.
  useEffect(() => {
    if (!duration) return;
    const timer = setTimeout(() => dismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, item.revision, expanded]);

  const shown = useSharedValue(0);
  const swipe = useSharedValue(0);
  const offset = useSharedValue(place.offset);
  const scale = useSharedValue(place.scale);
  const opacity = useSharedValue(place.opacity);
  useEffect(() => {
    shown.set(withTiming(leaving ? 0 : 1, { duration: still ? 0 : leaving ? LEAVE_MS : 280, easing: Easing.out(Easing.cubic) }));
  }, [leaving, shown, still]);
  useEffect(() => {
    const move = (value: number) => (still ? withTiming(value, { duration: 0 }) : withSpring(value, SPRING));
    offset.set(move(place.offset));
    scale.set(move(place.scale));
    opacity.set(withTiming(place.opacity, { duration: still ? 0 : 200 }));
  }, [offset, opacity, place.offset, place.opacity, place.scale, scale, still]);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        .activeOffsetX([-12, 12])
        .failOffsetY([-14, 14])
        .onUpdate((event) => {
          swipe.set(event.translationX);
        })
        .onEnd((event, success) => {
          if (success && (Math.abs(event.translationX) > 90 || Math.abs(event.velocityX) > 800)) {
            swipe.set(withTiming(Math.sign(event.translationX) * 480, { duration: LEAVE_MS }));
            scheduleOnRN(dismiss, id);
          } else swipe.set(withSpring(0, SPRING));
        }),
    [id, swipe],
  );
  const motion = useAnimatedStyle(() => ({
    opacity: shown.get() * opacity.get(),
    transform: [{ translateX: swipe.get() }, { translateY: -offset.get() + 24 * (1 - shown.get()) }, { scale: scale.get() }],
  }));

  const covered = place.depth > 0;
  return (
    <Animated.View
      pointerEvents={covered || leaving ? "none" : "box-none"}
      accessibilityElementsHidden={covered}
      importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
      aria-hidden={covered}
      style={[styles.place, { zIndex: 10 - index }, motion]}
    >
      <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
        <View
          collapsable={false}
          accessibilityLiveRegion={tone === "error" ? "assertive" : "polite"}
          onLayout={covered ? undefined : (event) => onHeight(id, event.nativeEvent.layout.height)}
          style={[
            shadowPop,
            covered && { elevation: 0, height: place.height },
            pill ? styles.pillFrame : [styles.card, { backgroundColor: colors.surface, borderColor: covered ? colors.border : `${colors[LOOK[tone].tint]}40` }],
          ]}
        >
          {pill ? (
            <Pill item={item} />
          ) : (
            <View style={[styles.clip, covered && { height: "100%", opacity: 0 }]}>
              <Card item={item} still={still} more={more} onExpand={onExpand} />
            </View>
          )}
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

/** Height of the on-screen keyboard, which would otherwise cover the toasts. */
function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const up = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (event) => setHeight(event.endCoordinates.height));
    const down = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  return height;
}

/** Clears the floating tab bar and the pinned buttons of a screen. */
const FOOTER = 86;
const USUAL_HEIGHT = 70;

export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const theme = useTheme();
  const [heights, setHeights] = useState<Record<number, number>>({});
  const [opened, setOpened] = useState(false);
  // A pile that has been worked through starts closed the next time.
  if (opened && list.length < 2) setOpened(false);
  const staying = list.filter((item) => !item.leaving);
  const places = stackPlaces(staying.map((item) => ({ pill: !!item.pill, height: heights[item.id] ?? USUAL_HEIGHT })), opened);
  const hidden = places.filter((place) => place.depth > 0).length;
  const front = staying.findIndex((item) => !item.pill);
  if (!list.length) return null;
  return (
    <View pointerEvents="box-none" style={[theme.vars, StyleSheet.absoluteFill, { zIndex: 1000 }]}>
      <View pointerEvents="box-none" style={[styles.host, { marginBottom: keyboard ? keyboard + 12 : Math.max(insets.bottom, 12) + FOOTER }]}>
        {list.map((item, index) => {
          const at = staying.indexOf(item);
          return (
            <ToastSlot
              key={item.id}
              item={item}
              place={places[at]}
              index={index}
              more={at === front ? hidden : 0}
              expanded={opened}
              onExpand={() => setOpened(true)}
              onHeight={(id, height) => setHeights((old) => (old[id] === height ? old : { ...old, [id]: height }))}
            />
          );
        })}
      </View>
    </View>
  );
}

/** A leaving toast no longer has a place in the pile: it goes from where it last was. */
function ToastSlot({ place, ...rest }: Omit<Parameters<typeof Toast>[0], "place"> & { place: StackPlace | undefined }) {
  const [last, setLast] = useState(place);
  if (place && (!last || (Object.keys(place) as (keyof StackPlace)[]).some((key) => place[key] !== last[key]))) setLast(place);
  const at = place ?? last;
  return at ? <Toast place={at} {...rest} /> : null;
}

const styles = StyleSheet.create({
  host: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center" },
  place: { position: "absolute", left: 14, right: 14, bottom: 0, transformOrigin: "top" },
  card: { borderRadius: 22, borderWidth: 1 },
  clip: { borderRadius: 21, overflow: "hidden" },
  tile: { width: 44, height: 44, borderRadius: 15, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pillFrame: { alignSelf: "center", borderRadius: 999 },
  pill: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingVertical: 8, paddingLeft: 14, paddingRight: 8, borderRadius: 999 },
  tick: { width: 24, height: 24, borderRadius: 12, backgroundColor: "#6cb33f", alignItems: "center", justifyContent: "center" },
});
