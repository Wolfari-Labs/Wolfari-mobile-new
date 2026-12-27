import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { Easing, FadeInDown, FadeOut, FadeOutDown, LinearTransition } from "react-native-reanimated";

const settle = Easing.bezier(0.2, 0.8, 0.2, 1);
/** What both forms share slides from its old place to the new one. */
const slide = LinearTransition.duration(360).easing(settle);
/** What only the old form has is gone before the rest settles. */
const leave = FadeOut.duration(120);
/**
 * What only the new form has rises into the room made for it. Ready-made animations only: on the
 * web, Reanimated takes a block that came in with a `Keyframe` out of the page flow seconds later.
 */
const come = FadeInDown.duration(300).delay(70).easing(settle);

/** The sticky button bar comes up as the form changes and goes back down. */
export const footerGlide = { entering: FadeInDown.duration(300).easing(settle), exiting: FadeOutDown.duration(160) };

/** One block of the sign-in / sign-up page. Blocks keep their `key` in both forms to slide, not fade. */
export function Glide({ still, style, children }: { still: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View layout={still ? undefined : slide} entering={still ? undefined : come} exiting={still ? undefined : leave} style={style}>
      {children}
    </Animated.View>
  );
}
