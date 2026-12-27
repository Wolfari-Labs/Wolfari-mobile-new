import { useState } from "react";
import { cubicBezier, useReducedMotion } from "react-native-reanimated";

const PRESS_EASING = cubicBezier(0.23, 1, 0.32, 1);

/**
 * A press dips the face to 97%; with reduced motion it dims instead.
 * Two state changes per touch; Reanimated interpolates on the UI thread.
 */
export function usePressMotion(disabled = false) {
  // Read once when the app starts: every button uses this, so none of them listens on its own.
  const reduceMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  // Reconcile during render so re-enabling a mid-press control cannot revive it.
  if (pressed && disabled) setPressed(false);
  const down = pressed && !disabled;
  return {
    animatedStyle: {
      opacity: down && reduceMotion ? 0.8 : 1,
      transform: [{ scale: down && !reduceMotion ? 0.97 : 1 }],
      transitionProperty: "transform" as const,
      transitionDuration: reduceMotion ? 0 : 150,
      transitionTimingFunction: PRESS_EASING,
    },
    onPressIn: () => { if (!disabled) setPressed(true); },
    onPressOut: () => setPressed(false),
  };
}
