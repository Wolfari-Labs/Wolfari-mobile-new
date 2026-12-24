import { Image, type ImageSource } from "expo-image";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { interpolateColor, useAnimatedProps, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Ellipse, Path } from "react-native-svg";

import { useTheme } from "@/shared/theme/theme-provider";
import { cloudPlane, cloudPose, coverRadius, hazeOpacity, part, photoBox, plusPose, type Box, type Point } from "./model/page-flight";
import { PLANE_PATH } from "./plane-path";

const TRAIL = "#f7b52c";
const BUTTON_RADIUS = 31;
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The round button opens into the new page while its plus flies to the close button. */
export function PlusOverlay({ clock, veil, from, to }: {
  clock: SharedValue<number>;
  /** Opacity of the page-coloured cover, for the hand-over to and from the real page. */
  veil: SharedValue<number>;
  from: Point;
  to: Point;
}) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const radius = coverRadius(from, width, height);
  const disc = { position: "absolute", left: from.x - radius, top: from.y - radius, width: radius * 2, height: radius * 2, borderRadius: radius } as const;
  const { primary, primaryForeground, ink } = colors;

  const whole = useAnimatedStyle(() => ({ opacity: veil.get() }));
  const green = useAnimatedStyle(() => {
    const start = BUTTON_RADIUS / radius;
    const { green: size, page } = plusPose(clock.get(), from, to);
    // Hidden once the page covers it, so it never shines through the fading cover.
    return { opacity: page >= 1 ? 0 : 1, transform: [{ scale: start + (1 - start) * size }] };
  });
  const page = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0.0001, plusPose(clock.get(), from, to).page) }] }));
  const plus = useAnimatedStyle(() => {
    const { x, y, angle, scale } = plusPose(clock.get(), from, to);
    return { transform: [{ translateX: x - 14 }, { translateY: y - 14 }, { rotate: `${angle}deg` }, { scale }] };
  });
  const bar = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(plusPose(clock.get(), from, to).ink, [0, 1], [primaryForeground, ink]) }));
  const trail = useAnimatedProps(() => ({ d: plusPose(clock.get(), from, to).trail }));
  const trailFade = useAnimatedStyle(() => ({ opacity: plusPose(clock.get(), from, to).trailOpacity }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, whole]}>
      <Animated.View style={[disc, { backgroundColor: primary }, green]} />
      <Animated.View style={[disc, { backgroundColor: colors.background }, page]} />
      <Animated.View style={[StyleSheet.absoluteFill, trailFade]}>
        <Svg width="100%" height="100%">
          <AnimatedPath animatedProps={trail} fill="none" stroke={TRAIL} strokeWidth={5} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.plus, plus]}>
        <Animated.View style={[styles.bar, { left: 3, top: 12.7, width: 22, height: 2.6 }, bar]} />
        <Animated.View style={[styles.bar, { left: 12.7, top: 3, width: 2.6, height: 22 }, bar]} />
      </Animated.View>
    </Animated.View>
  );
}

/** Two cloud shapes, as circles (x, y, radius) in a 450 x 320 box, and where the six of them hang. */
const SHAPES = [
  [[60, 210, 72], [150, 165, 98], [260, 120, 116], [375, 175, 96], [250, 225, 120]],
  [[70, 190, 88], [170, 130, 112], [285, 160, 104], [385, 205, 78], [220, 220, 120]],
];
const PLACES = [[-190, -90], [150, 10], [-200, 170], [140, 270], [-180, 430], [160, 560]];
/** The outer circles reach past the box; an SVG would cut them off. */
const BLEED = 24;
/** The places above are drawn for this window; others scale them. */
const DRAWN = { width: 390, height: 844 };
const SKY = {
  light: { haze: "#f3fafc", top: "#ffffff", under: "#cfe6ef" },
  dark: { haze: "#16303a", top: "#2c4d59", under: "#1d3a45" },
};

function Cloud({ clock, index, top, under }: { clock: SharedValue<number>; index: number; top: string; under: string }) {
  const move = useAnimatedStyle(() => {
    const { x, y, scale } = cloudPose(clock.get(), index);
    return { transform: [{ translateX: x }, { translateY: y }, { scale }] };
  });
  const [left, y] = PLACES[index];
  const circles = SHAPES[index % 2];
  return (
    <Animated.View renderToHardwareTextureAndroid style={[{ position: "absolute", left: left - BLEED, top: y, width: 450 + BLEED * 2, height: 350 }, move]}>
      <Svg width={450 + BLEED * 2} height={350} viewBox={`${-BLEED} 0 ${450 + BLEED * 2} 350`}>
        {circles.map(([cx, cy, r]) => <Ellipse key={`u${cx}`} cx={cx} cy={cy + 20} rx={r} ry={r * 0.82} fill={under} />)}
        {circles.map(([cx, cy, r]) => <Ellipse key={`t${cx}`} cx={cx} cy={cy} rx={r} ry={r * 0.82} fill={top} />)}
      </Svg>
    </Animated.View>
  );
}

export type CardStart = { photo: ImageSource | number; box: Box; radius: number; plane: Point };

/** The card's photo grows, the plane crosses the clouds and they part over the trip. */
export function CloudOverlay({ clock, card }: {
  clock: SharedValue<number>;
  /** Absent on the way back: then only the clouds close and part. */
  card?: CardStart;
}) {
  const { scheme, colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const sky = SKY[scheme === "dark" ? "dark" : "light"];
  const fit = Math.max(width / DRAWN.width, height / DRAWN.height);
  const haze = useAnimatedStyle(() => ({ opacity: hazeOpacity(clock.get()) }));
  const clouds = useAnimatedStyle(() => ({ opacity: 1 - part(clock.get(), 0.78, 0.95) }));
  return (
    <View style={StyleSheet.absoluteFill}>
      {card && <CardPhoto clock={clock} card={card} width={width} height={height} cover={colors.background} />}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: sky.haze }, haze]} />
      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", overflow: "hidden" }, clouds]}>
        <View style={{ ...DRAWN, transform: [{ scale: fit }] }}>
          {PLACES.map((_, index) => <Cloud key={index} clock={clock} index={index} top={sky.top} under={sky.under} />)}
        </View>
      </Animated.View>
      {card && <Plane clock={clock} from={card.plane} width={width} height={height} color={colors.primary} />}
    </View>
  );
}

function CardPhoto({ clock, card, width, height, cover }: { clock: SharedValue<number>; card: CardStart; width: number; height: number; cover: string }) {
  const { box, radius } = card;
  const dim = useAnimatedStyle(() => ({ opacity: clock.get() < 0.5 ? 0.6 * part(clock.get(), 0, 0.4) : 0 }));
  const photo = useAnimatedStyle(() => ({ opacity: clock.get() < 0.5 ? 1 : 0, ...photoBox(clock.get(), box, radius, width, height) }));
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: cover }, dim]} />
      <Animated.View style={[{ position: "absolute", overflow: "hidden" }, photo]}>
        <Image source={card.photo} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.2)" }]} />
      </Animated.View>
    </>
  );
}

function Plane({ clock, from, width, height, color }: { clock: SharedValue<number>; from: Point; width: number; height: number; color: string }) {
  const plane = useAnimatedStyle(() => {
    const { x, y, angle, flip, scale } = cloudPlane(clock.get(), from, width, height);
    return { transform: [{ translateX: x - 24 }, { translateY: y - 24 }, { rotate: `${angle}deg` }, { scale }, { scaleY: flip }] };
  });
  const trail = useAnimatedProps(() => ({ d: cloudPlane(clock.get(), from, width, height).trail }));
  const fade = useAnimatedStyle(() => ({ opacity: cloudPlane(clock.get(), from, width, height).trailOpacity }));
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, fade]}>
        <Svg width="100%" height="100%">
          <AnimatedPath animatedProps={trail} fill="none" stroke={TRAIL} strokeWidth={5} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.plane, plane]}>
        <Svg width={48} height={48} viewBox="0 0 48 48">
          <Path d={PLANE_PATH} fill={color} />
        </Svg>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  plus: { position: "absolute", left: 0, top: 0, width: 28, height: 28 },
  bar: { position: "absolute", borderRadius: 1.3 },
  plane: { position: "absolute", left: 0, top: 0, width: 48, height: 48 },
});
