import { CircleAlert, CircleCheck, Info, X, type LucideIcon } from "lucide-react-native";
import { useEffect, useSyncExternalStore } from "react";
import { AccessibilityInfo, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/shared/theme/theme-provider";
import { shadowPop } from "@/shared/theme/tokens";

/**
 * Floating snackbars (web-new Sonner). One host sits in the root layout, so a message survives
 * navigation; newest first, at most three, each closes on tap or after its timer.
 */
type Tone = "success" | "error" | "info";
type ToastOptions = { title?: string; action?: { label: string; onPress: () => void }; duration?: number };
type ToastItem = ToastOptions & { id: number; message: string; tone: Tone };

const listeners = new Set<() => void>();
let items: ToastItem[] = [];
let nextId = 1;
const emit = () => listeners.forEach((listener) => listener());

function show(tone: Tone, message: string, options: ToastOptions = {}) {
  const id = nextId++;
  items = [{ ...options, id, message, tone }, ...items].slice(0, 3);
  emit();
  AccessibilityInfo.announceForAccessibility([options.title, message].filter(Boolean).join(". "));
  return id;
}
function dismiss(id: number) {
  items = items.filter((item) => item.id !== id);
  emit();
}

export const toast = {
  success: (message: string, options?: ToastOptions) => show("success", message, options),
  error: (message: string, options?: ToastOptions) => show("error", message, options),
  info: (message: string, options?: ToastOptions) => show("info", message, options),
  dismiss,
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = () => items;

const LOOK: Record<Tone, { icon: LucideIcon; color: "success" | "danger" | "primary" }> = {
  success: { icon: CircleCheck, color: "success" },
  error: { icon: CircleAlert, color: "danger" },
  info: { icon: Info, color: "primary" },
};

function Toast({ item }: { item: ToastItem }) {
  const { colors } = useTheme();
  const { icon: Glyph, color } = LOOK[item.tone];
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), item.duration ?? (item.action || item.tone === "error" ? 6000 : 3800));
    return () => clearTimeout(timer);
  }, [item]);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={shadowPop}
      className="w-full flex-row items-start gap-3 rounded-card border border-border bg-surface py-3 pl-3.5 pr-2"
    >
      <View className="pt-0.5">
        <Glyph size={20} color={colors[color]} />
      </View>
      <View className="flex-1 gap-0.5">
        {item.title && <Text className="font-sans-bold text-[14px] text-ink">{item.title}</Text>}
        <Text className="font-sans text-[14px] leading-[20px] text-foreground">{item.message}</Text>
      </View>
      {item.action && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            dismiss(item.id);
            item.action?.onPress();
          }}
          className="h-9 justify-center rounded-full px-3 active:bg-primary-soft"
        >
          <Text className="font-sans-bold text-[14px] text-primary">{item.action.label}</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng thông báo" hitSlop={6} onPress={() => dismiss(item.id)} className="h-9 w-9 items-center justify-center rounded-full">
        <X size={16} color={colors.mutedForeground} />
      </Pressable>
    </View>
  );
}

export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  if (!list.length) return null;
  return (
    <View pointerEvents="box-none" style={[theme.vars, { position: "absolute", top: insets.top + 10, left: 14, right: 14, gap: 8, zIndex: 1000 }]}>
      {list.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </View>
  );
}
