import { useState, type ReactNode } from "react";
import { Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { SvgXml } from "react-native-svg";

import { useTheme } from "@/shared/theme/theme-provider";
import { fonts } from "@/shared/theme/tokens";
import { BRUSH_HEIGHT, brushFor } from "./brush-strokes";

/** Uncovers its content from left to right, as if it were being written. `progress`: 0 hidden, 1 whole. */
export function Reveal({ progress, style, children }: { progress: SharedValue<number>; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const width = useSharedValue(0);
  // The window slides in while its content slides back, so only transforms change.
  const window = useAnimatedStyle(() => {
    const t = Math.max(0, Math.min(1, progress.get()));
    return { opacity: t > 0 ? 1 : 0, transform: [{ translateX: (t - 1) * width.get() }] };
  });
  const content = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - Math.max(0, Math.min(1, progress.get()))) * width.get() }] }));
  return (
    <Animated.View onLayout={(event) => width.set(event.nativeEvent.layout.width)} style={[style, { overflow: "hidden" }, window]}>
      <Animated.View style={content}>{children}</Animated.View>
    </Animated.View>
  );
}

function Stroke({ width, em, ink }: { width: number; em: number; ink?: SharedValue<number> }) {
  const size = { width: width + em, height: em * 1.41 };
  const stroke = brushFor((size.width / size.height) * BRUSH_HEIGHT);
  const art = (
    <SvgXml
      xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${stroke.width} ${BRUSH_HEIGHT}" preserveAspectRatio="none">${stroke.paths}</svg>`}
      {...size}
    />
  );
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: em * -0.41, top: em * -0.09, ...size, transform: [{ rotate: `${-307 / stroke.width}deg` }] }}>
      {ink ? <Reveal progress={ink}>{art}</Reveal> : art}
    </View>
  );
}

/**
 * Fraunces title whose marked words stand on a brush stroke; `tail` follows them. End `lead` with a
 * line break to start the marked words on a new line. `ink` paints the stroke from 0 to 1; without it the stroke is there.
 */
export function BrushTitle({ lead, mark, tail = "", size = 32, ink, style }: { lead: string; mark: string; tail?: string; size?: number; ink?: SharedValue<number>; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const text = { fontFamily: fonts.display, fontSize: size, lineHeight: size + 4, letterSpacing: -0.6, color: colors.ink };
  const words = (part: string) =>
    part.trim().split(" ").map((word, index) => (
      <Text key={index} style={text}>{`${word}\u00a0`}</Text>
    ));
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${lead.trim()} ${mark} ${tail}`.trim()} style={[{ flexDirection: "row", flexWrap: "wrap" }, style]}>
      {words(lead)}
      {lead.endsWith("\n") && <View style={{ width: "100%" }} />}
      <View style={tail ? { marginRight: size * 0.24 } : undefined} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && <Stroke width={width} em={size * fontScale} ink={ink} />}
        <Text style={text}>{mark}</Text>
      </View>
      {!!tail && words(tail)}
    </View>
  );
}
