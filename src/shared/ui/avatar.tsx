import { Image } from "expo-image";
import { Text, View } from "react-native";

import { useTheme } from "@/shared/theme/theme-provider";
import type { Palette } from "@/shared/theme/tokens";

const AVATAR_TONES: [keyof Palette, keyof Palette][] = [
  ["primarySoft", "primarySoftForeground"],
  ["accentSoft", "accentSoftForeground"],
  ["sunSoft", "sunSoftForeground"],
  ["infoSoft", "info"],
];

/** First + last initial, as the web Avatar does. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

function toneIndex(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h) % AVATAR_TONES.length;
}

/** Web Avatar: photo or initials on a soft tone, ringed with the surface colour. */
export function Avatar({ name, uri, size = 40, ring = true }: { name: string; uri?: string | null; size?: number; ring?: boolean }) {
  const { colors } = useTheme();
  const [bg, fg] = AVATAR_TONES[toneIndex(name)];
  const box = { width: size, height: size, borderRadius: size / 2, borderWidth: ring ? 2 : 0, borderColor: colors.surface };
  if (uri) return <Image source={{ uri }} style={box} contentFit="cover" accessibilityIgnoresInvertColors />;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={[box, { backgroundColor: colors[bg] }]} className="items-center justify-center">
      <Text style={{ color: colors[fg], fontSize: Math.round(size * 0.38) }} className="font-sans-bold">
        {initials(name)}
      </Text>
    </View>
  );
}

/** Overlapping avatars for "4 người đi" style summaries. */
export function AvatarStack({ names, size = 30, max = 4 }: { names: string[]; size?: number; max?: number }) {
  return (
    <View className="flex-row">
      {names.slice(0, max).map((n, i) => (
        <View key={`${n}-${i}`} style={{ marginLeft: i ? -Math.round(size * 0.3) : 0 }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
    </View>
  );
}
