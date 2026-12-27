import { useId } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, type AnimatedStyle, type SharedValue } from "react-native-reanimated";
import { SvgXml } from "react-native-svg";

import { useTheme } from "@/shared/theme/theme-provider";
import { sceneSheet } from "@/shared/ui/empty-scene";
import { SCENE_CLIP, SCENE_HEIGHT, SCENE_WIDTH, sceneLayers } from "@/shared/ui/empty-scenes";
import { flagPose, friendHop, landscapePose, letterPose } from "../letter-scene";

const [sky, sun, hills, pole, cloth, ...frame] = sceneLayers("done").map((layer) => layer.svg);
const [, cloud, , envelope, badge] = sceneLayers("mail").map((layer) => layer.svg);
/** The foot of the pole and the side of the cloth that is tied to it. */
const POLE = [81, 134];
const CLOTH = [83, 106];

/** Art that moves behind the round window: the window clips it, not its own drawing. */
const loose = (svg: string) => svg.replace(' clip-path="url(#{id})"', "");

function Friend({ clock, index, unit, style, children }: { clock: SharedValue<number>; index: number; unit: number; style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const hop = useAnimatedStyle(() => ({ transform: [{ translateY: friendHop(clock.get(), index) * unit }] }));
  return <Animated.View style={[style, hop]}>{children}</Animated.View>;
}

/** The scene of "check your mail" turning into the one of "verified". `clock` in milliseconds. */
export function LetterToFlag({ clock, size }: { clock: SharedValue<number>; size: number }) {
  const { colors, scheme } = useTheme();
  const id = `flag${useId().replace(/\W/g, "")}`;
  const unit = size / SCENE_WIDTH;
  const height = Math.round(unit * SCENE_HEIGHT);
  const box = { width: size, height };
  const art = (svg: string, key: string) => <SvgXml xml={sceneSheet(svg, { gap: colors.background, scheme, id: id + key })} {...box} />;
  const pivot = ([x, y]: number[]) => ({ transformOrigin: [x * unit, y * unit, 0] });
  const opening = { left: (SCENE_CLIP.x - SCENE_CLIP.r) * unit, top: (SCENE_CLIP.y - SCENE_CLIP.r) * unit, size: SCENE_CLIP.r * 2 * unit };
  const behind = { position: "absolute", left: -opening.left, top: -opening.top, ...box } as const;

  const cloudMove = useAnimatedStyle(() => ({ opacity: landscapePose(clock.get()).cloud }));
  const sunMove = useAnimatedStyle(() => ({ transform: [{ translateY: landscapePose(clock.get()).sun * unit }] }));
  const hillsMove = useAnimatedStyle(() => ({ transform: [{ translateY: landscapePose(clock.get()).hills * unit }] }));
  const letterMove = useAnimatedStyle(() => {
    const { opacity, y, scale } = letterPose(clock.get());
    return { opacity, transform: [{ translateY: y * unit }, { scale }] };
  });
  const poleMove = useAnimatedStyle(() => ({ opacity: flagPose(clock.get()).poleShown, transform: [{ scaleY: flagPose(clock.get()).pole }] }));
  const clothMove = useAnimatedStyle(() => {
    const { cloth: open, clothShown, wave } = flagPose(clock.get());
    return { opacity: clothShown, transform: [{ scaleX: open }, { skewY: `${wave}deg` }] };
  });
  const layer = (svg: string, key: string, move: AnimatedStyle<ViewStyle>, at: number[] = [SCENE_CLIP.x, SCENE_CLIP.y]) => (
    <Animated.View key={key} style={[behind, pivot(at), move]}>
      {art(loose(svg), key)}
    </Animated.View>
  );
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={box}>
      <View style={StyleSheet.absoluteFill}>{art(sky, "sky")}</View>
      <View style={{ position: "absolute", left: opening.left, top: opening.top, width: opening.size, height: opening.size, borderRadius: opening.size / 2, overflow: "hidden" }}>
        {layer(cloud, "cloud", cloudMove)}
        {layer(sun, "sun", sunMove)}
        {layer(hills, "hills", hillsMove)}
        {layer(envelope + badge, "letter", letterMove)}
        {layer(pole, "pole", poleMove, POLE)}
        {layer(cloth, "cloth", clothMove, CLOTH)}
      </View>
      {frame.map((svg, index) =>
        // Each friend is an arm of the ring, then a head; the plane comes last.
        index % 2 ? (
          <Friend key={index} clock={clock} index={(index - 1) / 2} unit={unit} style={StyleSheet.absoluteFill}>
            {art(svg, `f${index}`)}
          </Friend>
        ) : (
          <View key={index} style={StyleSheet.absoluteFill}>
            {art(svg, `f${index}`)}
          </View>
        ),
      )}
    </View>
  );
}
