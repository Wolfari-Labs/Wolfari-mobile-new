import { useContext, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import { NightProvider, ThemeChangeContext, type Spot } from "./theme-provider";
import { dark } from "./tokens";

const RING = "#f7b52c";

/**
 * Wraps a part of the screen that takes part in the change of theme. While the theme changes, a
 * second copy of the children in dark colours lies over them, seen through a circle that grows
 * from the pressed button (or shrinks back into it). Outside a change it only renders the children.
 * Values read from `useTheme` outside `children` stay light in the copy, so read them inside.
 */
export function ThemeReveal({ page = false, pointerEvents, style, children }: PropsWithChildren<{
  /** The page itself, as opposed to something floating over it: opaque, and it draws the ring. */
  page?: boolean;
  pointerEvents?: "box-none";
  style?: StyleProp<ViewStyle>;
}>) {
  const { register, share } = useContext(ThemeChangeContext);
  const host = useRef<ComponentRef<typeof View>>(null);
  const ready = useRef<(() => void) | undefined>(undefined);
  const [box, setBox] = useState<{ x: number; y: number; width: number; height: number; radius: number }>();

  useEffect(
    () =>
      register({
        begin: ({ x, y, radius }: Spot) =>
          new Promise<void>((resolve) => {
            ready.current = resolve;
            if (!host.current) return resolve();
            host.current.measureInWindow((left, top, width, height) => {
              // Another tab or screen covers this one.
              if (!width || !height) return resolve();
              setBox({ x: x - left, y: y - top, width, height, radius });
            });
          }),
        end: () => setBox(undefined),
      }),
    [register],
  );
  // The copy is on screen: the change can start.
  useEffect(() => {
    if (box) ready.current?.();
  }, [box]);

  const grow = useAnimatedStyle(() => {
    const size = Math.max(0.001, share.get());
    return { opacity: share.get() <= 0.001 ? 0 : 1, transform: [{ scale: size }] };
  });
  // Undoes the scale of the circle, so the copy stays exactly over the original.
  const still = useAnimatedStyle(() => ({ transform: [{ scale: 1 / Math.max(0.001, share.get()) }] }));
  const ring = useAnimatedStyle(() => ({ opacity: share.get() > 0.001 ? Math.max(0, 0.9 - share.get()) : 0, transform: [{ scale: Math.max(0.001, share.get()) }] }));

  const circle = box && ({ position: "absolute", left: box.x - box.radius, top: box.y - box.radius, width: box.radius * 2, height: box.radius * 2, borderRadius: box.radius } as const);
  return (
    <View ref={host} collapsable={false} pointerEvents={pointerEvents} style={style}>
      {children}
      {box && circle && (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={StyleSheet.absoluteFill}>
          <Animated.View style={[circle, { overflow: "hidden" }, grow]}>
            <Animated.View
              style={[
                { position: "absolute", left: box.radius - box.x, top: box.radius - box.y, width: box.width, height: box.height, transformOrigin: [box.x, box.y, 0] },
                still,
              ]}
            >
              <NightProvider style={{ width: box.width, height: box.height, backgroundColor: page ? dark.background : undefined }}>{children}</NightProvider>
            </Animated.View>
          </Animated.View>
          {page && <Animated.View style={[circle, { borderWidth: 9, borderColor: RING }, ring]} />}
        </View>
      )}
    </View>
  );
}
