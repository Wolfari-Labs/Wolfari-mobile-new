import { useEffect, useId, useState } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";

import { useMotionActive } from "@/shared/hooks/use-motion-active";
import { useTheme } from "@/shared/theme/theme-provider";
import { SCENE_CLIP, SCENE_HEIGHT, SCENE_WIDTH, sceneLayers, type SceneLayer, type SceneMotion, type SceneName } from "./empty-scenes";

export type { SceneName };

/** Same timings as web-new (index.css, "Empty-state scenes"). Moves are in scene units. */
type Track = { duration: number; at: number[]; rotate?: number[]; scale?: number[]; x?: number[]; y?: number[]; opacity?: number[] };
const TRACKS: Record<SceneMotion, Track> = {
  head: { duration: 4000, at: [0, 0.7, 0.8, 1], scale: [1, 1, 1.09, 1] },
  needle: { duration: 3600, at: [0, 0.5, 1], rotate: [-7, 9, -7] },
  spin: { duration: 5000, at: [0, 0.45, 0.6, 1], rotate: [0, 250, 200, 360] },
  plane: { duration: 3000, at: [0, 0.5, 1], x: [0, 5, 0], y: [0, -4, 0] },
  pulse: { duration: 2400, at: [0, 0.5, 1], scale: [1, 1.1, 1] },
  flag: { duration: 2000, at: [0, 0.5, 1], rotate: [0, -6, 0] },
  seek: { duration: 3400, at: [0, 0.5, 1], x: [-4, 6, -4], y: [2, -3, 2] },
  hang: { duration: 2800, at: [0, 0.5, 1], rotate: [-3, 3, -3] },
  coin: { duration: 2800, at: [0, 0.6, 0.78, 1], y: [0, 0, 9, 0] },
  twinkle: { duration: 2600, at: [0, 0.5, 1], opacity: [1, 0.35, 1] },
};

/** The native driver rejects `easing` in interpolate, so ease each step by sampling it. */
function easeSteps(at: number[], values: number[]) {
  const ease = Easing.inOut(Easing.ease);
  const out = { at: [at[0]], values: [values[0]] };
  for (let step = 1; step < at.length; step++)
    for (let part = 1; part <= 6; part++) {
      out.at.push(at[step - 1] + ((at[step] - at[step - 1]) * part) / 6);
      out.values.push(values[step - 1] + (values[step] - values[step - 1]) * ease(part / 6));
    }
  return out;
}

/** One moving part on its own full-size layer, so the native driver only moves a view. */
function MovingLayer({ layer, xml, width, height }: { layer: SceneLayer & { motion: SceneMotion }; xml: string; width: number; height: number }) {
  const [progress] = useState(() => new Animated.Value(0));
  const track = TRACKS[layer.motion];
  const { delay = 0 } = layer;
  useEffect(() => {
    const loop = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(Animated.timing(progress, { toValue: 1, duration: track.duration, easing: Easing.linear, useNativeDriver: true })),
    ]);
    loop.start();
    return () => loop.stop();
  }, [delay, progress, track]);

  const unit = width / SCENE_WIDTH;
  const followDegrees = (values: number[]) => {
    const eased = easeSteps(track.at, values);
    return progress.interpolate({ inputRange: eased.at, outputRange: eased.values.map((value) => `${value}deg`) });
  };
  const follow = (values: number[]) => {
    const eased = easeSteps(track.at, values);
    return progress.interpolate({ inputRange: eased.at, outputRange: eased.values });
  };
  const scaled = (values: number[]) => values.map((value) => value * unit);
  const [x, y] = layer.pivot ?? [SCENE_WIDTH / 2, SCENE_HEIGHT / 2];
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          transformOrigin: [x * unit, y * unit, 0],
          opacity: track.opacity ? follow(track.opacity) : 1,
          transform: [
            ...(track.x ? [{ translateX: follow(scaled(track.x)) }] : []),
            ...(track.y ? [{ translateY: follow(scaled(track.y)) }] : []),
            ...(track.rotate ? [{ rotate: followDegrees(track.rotate) }] : []),
            ...(track.scale ? [{ scale: follow(track.scale) }] : []),
          ],
        },
      ]}
    >
      <SvgXml xml={xml} width={width} height={height} />
    </Animated.View>
  );
}

/** One drawing of a scene as a whole SVG. `gap` is the colour the art sits on; `id` names its clip circle. */
export function sceneSheet(body: string, { gap, scheme, id }: { gap: string; scheme: "light" | "dark"; id: string }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}"><defs><clipPath id="{id}"><circle cx="0" cy="0" r="${SCENE_CLIP.r}"/></clipPath></defs>${body}</svg>`
    .replaceAll("{gap}", gap)
    .replaceAll("{sky}", scheme === "dark" ? "#15323a" : "#eff9fb")
    .replaceAll("{id}", id);
}

/**
 * Empty-state art drawn from the logo, the same scenes as web-new. Decorative: the title next to it
 * carries the meaning. `on` is the colour the art sits on. Still with reduced motion or off screen.
 */
export function EmptyScene({ name, size = 168, on = "surface", style }: { name: SceneName; size?: number; on?: "surface" | "background" | "sunSoft" | "accentSoft"; style?: StyleProp<ViewStyle> }) {
  const { colors, scheme } = useTheme();
  const active = useMotionActive();
  const id = `scene${useId().replace(/\W/g, "")}`;
  const height = Math.round((size * SCENE_HEIGHT) / SCENE_WIDTH);
  const sheet = (body: string, key: string) => sceneSheet(body, { gap: colors[on], scheme, id: `${id}${key}` });
  const layers = sceneLayers(name);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width: size, height }, style]}>
      {active ? (
        layers.map((layer, index) =>
          layer.motion ? (
            <MovingLayer key={index} layer={{ ...layer, motion: layer.motion }} xml={sheet(layer.svg, `l${index}`)} width={size} height={height} />
          ) : (
            <View key={index} style={StyleSheet.absoluteFill}>
              <SvgXml xml={sheet(layer.svg, `l${index}`)} width={size} height={height} />
            </View>
          ),
        )
      ) : (
        <SvgXml xml={sheet(layers.map((layer) => layer.svg).join(""), "still")} width={size} height={height} />
      )}
    </View>
  );
}
