import type { ComponentRef, ReactNode, Ref } from "react";
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { usePressMotion } from "@/shared/hooks/use-press-motion";
import { cn } from "./cn";

export type PressProps = Omit<PressableProps, "children"> & {
  ref?: Ref<ComponentRef<typeof View>>;
  /** Where it sits among its siblings: size, flex, margins. */
  className?: string;
  /** How it looks: fill, border, padding. This part dips under the finger. */
  face?: string;
  faceStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * The touch behind every pill and round button: the target stays put while its face dips.
 * Nothing in here may use flexGrow: React Native lays out in Yoga's compatibility mode, where a
 * growing child stretches a short button (self-start, self-center) to the height of the whole page.
 * The web preview does not show it. A target taller than its face centres it instead.
 */
export function Press({ className, face, faceStyle, disabled, onPressIn, onPressOut, children, ...rest }: PressProps) {
  const press = usePressMotion(!!disabled);
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={(event) => {
        press.onPressIn();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        press.onPressOut();
        onPressOut?.(event);
      }}
      className={cn("justify-center", className)}
    >
      <Animated.View style={press.animatedStyle}>
        <View style={faceStyle} className={face}>
          {children}
        </View>
      </Animated.View>
    </Pressable>
  );
}
