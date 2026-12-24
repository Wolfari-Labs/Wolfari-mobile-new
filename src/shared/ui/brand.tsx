import { Image, type ImageSource } from "expo-image";
import type { ReactNode } from "react";
import {
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import { highlighter, light } from "@/shared/theme/tokens";
import { cn } from "./cn";

/**
 * Decoration kept on purpose ("giữ chút trang trí"): onboarding, auth, empty and success states
 * only. Product screens stay plain web-new.
 */

export const photos = {
  dalat: require("@/assets/photos/dalat.webp"),
  dalatStreet: require("@/assets/photos/dalat-street.webp"),
  hoian: require("@/assets/photos/hoian.webp"),
  hoianStreet: require("@/assets/photos/hoian-street.webp"),
  halong: require("@/assets/photos/halong.webp"),
  hagiang: require("@/assets/photos/hagiang.webp"),
  hanoi: require("@/assets/photos/hanoi.webp"),
  hue: require("@/assets/photos/hue.webp"),
  danang: require("@/assets/photos/danang.webp"),
  ninhbinh: require("@/assets/photos/ninhbinh.webp"),
  phuquoc: require("@/assets/photos/phuquoc.webp"),
  friends: require("@/assets/photos/friends.webp"),
} satisfies Record<string, ImageSource>;

const brand = {
  mark: require("@/assets/brand/logo/wolfari-mark.png"),
  wordmark: require("@/assets/brand/logo/wolfari-wordmark.png"),
  wordmarkDark: require("@/assets/brand/logo/wolfari-wordmark-dark.png"),
} satisfies Record<string, ImageSource>;

/** The Wolfari mark: a compass ringed by four travel companions. */
export function WolfMark({ size = 40 }: { size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={brand.mark} style={{ width: size, height: size }} contentFit="contain" />
    </View>
  );
}

/** Mark plus wordmark; the wordmark switches to its light version in dark mode. */
export function Logo({ size = 36 }: { size?: number }) {
  const { scheme } = useTheme();
  const height = Math.round(size * 0.6);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Wolfari"
      className="flex-row items-center gap-2 self-start"
    >
      <WolfMark size={size} />
      <Image
        source={scheme === "dark" ? brand.wordmarkDark : brand.wordmark}
        style={{ height, aspectRatio: 845 / 194 }}
        contentFit="contain"
      />
    </View>
  );
}

/** Hand-written note in Patrick Hand, slightly tilted. */
export function Hand({
  children,
  size = 21,
  rotate = -2,
  tone = "accent",
  style,
}: {
  children: ReactNode;
  size?: number;
  rotate?: number;
  tone?: "accent" | "ink" | "primary";
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  // "accent" is the soft orange note colour; actions stay teal.
  const color =
    tone === "ink"
      ? colors.ink
      : tone === "primary"
        ? colors.primary
        : colors.accentSoftForeground;
  return (
    <Text
      style={[
        {
          fontSize: size,
          lineHeight: Math.round(size * 1.15),
          color,
          transform: [{ rotate: `${rotate}deg` }],
        },
        style,
      ]}
      className="font-hand"
    >
      {children}
    </Text>
  );
}

/** Marker highlight on a word inside a Display/Heading line. */
export function Mark({ children }: { children: ReactNode }) {
  return (
    <Text
      style={{ backgroundColor: highlighter, color: light.ink }}
    >{` ${children} `}</Text>
  );
}

/** Strip of masking tape on top of a paper card. */
export function Tape({ tint = "sun" }: { tint?: "sun" | "teal" }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: -11,
        left: "50%",
        width: 72,
        height: 22,
        marginLeft: -36,
        backgroundColor:
          tint === "sun" ? "rgba(244,183,64,0.55)" : "rgba(12,117,96,0.25)",
        transform: [{ rotate: "-3deg" }],
        zIndex: 1,
      }}
    />
  );
}

/** Taped polaroid photo with a hand-written caption. */
export function Polaroid({
  source,
  caption,
  label,
  width = 160,
  height = 130,
  rotate = -3,
  style,
}: {
  source: ImageSource;
  caption: string;
  label: string;
  width?: number;
  height?: number;
  rotate?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[
        {
          width,
          padding: 9,
          paddingBottom: 0,
          backgroundColor: "#fff",
          transform: [{ rotate: `${rotate}deg` }],
          shadowColor: "#1f1b14",
          shadowOpacity: 0.16,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 10 },
          elevation: 6,
        },
        style,
      ]}
    >
      <Tape />
      <Image
        source={source}
        style={{ width: "100%", height }}
        contentFit="cover"
        transition={150}
      />
      <Text
        style={{ color: light.ink }}
        className="px-0.5 pb-2.5 pt-1.5 text-center font-hand text-[18px]"
      >
        {caption}
      </Text>
    </View>
  );
}

/** Progress pills for the onboarding steps. */
export function StepDots({
  index,
  count,
  className,
}: {
  index: number;
  count: number;
  className?: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`Bước ${index + 1} trên ${count}`}
      className={cn("flex-1 flex-row items-center gap-2", className)}
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          className={cn(
            "h-[5px] flex-1 rounded-full",
            i === index
              ? "bg-primary"
              : i < index
                ? "bg-ink"
                : "bg-surface-sunken",
          )}
        />
      ))}
    </View>
  );
}
