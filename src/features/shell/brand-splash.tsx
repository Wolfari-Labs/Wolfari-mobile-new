import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { PLANE_PATH } from "./plane-path";

/** Same mint as the native splash (app.json), so the hand-over is seamless. */
const BACKGROUND = "#E6F7F6";
const ARCS = [
  { color: "#3BA5E3", d: "M21.1 13A33 33 0 0 1 58.9 13", x: 40, y: 7 },
  { color: "#2CCFD3", d: "M67 21.1A33 33 0 0 1 67 58.9", x: 73, y: 40 },
  { color: "#F7B52C", d: "M58.9 67A33 33 0 0 1 21.1 67", x: 40, y: 73 },
  { color: "#6CB33F", d: "M13 58.9A33 33 0 0 1 13 21.1", x: 7, y: 40 },
];
const TRACK = 180;

let uncovered = false;
const waiting = new Set<() => void>();

/** Runs `play` once the splash starts to fade, so the entrance of the first page is not played behind it. */
export function whenUncovered(play: () => void) {
  if (uncovered) play();
  else waiting.add(play);
  return () => {
    waiting.delete(play);
  };
}

function uncover() {
  uncovered = true;
  waiting.forEach((play) => play());
  waiting.clear();
}

/**
 * Animated brand splash played once over the app right after the native splash hides: the compass
 * ring turns in, the mark pops, the wordmark rises and a plane crosses the loading track. Fades out
 * on its own; with reduced motion it only holds briefly.
 */
export function BrandSplash() {
  const { reduceMotion } = useAccessibilityPreferences();
  const [done, setDone] = useState(false);
  const arcs = useState(() => ARCS.map(() => new Animated.Value(0)))[0];
  const mark = useState(() => new Animated.Value(0))[0];
  const word = useState(() => new Animated.Value(0))[0];
  const spin = useState(() => new Animated.Value(0))[0];
  const plane = useState(() => new Animated.Value(0))[0];
  const fade = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    if (reduceMotion) {
      [...arcs, mark, word].forEach((value) => value.setValue(1));
      const timer = setTimeout(() => {
        uncover();
        setDone(true);
      }, 400);
      return () => clearTimeout(timer);
    }
    const native = { useNativeDriver: true };
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, ...native })).start();
    Animated.timing(plane, { toValue: 1, duration: 1300, delay: 450, easing: Easing.inOut(Easing.quad), ...native }).start();
    Animated.sequence([
      Animated.stagger(110, arcs.map((value) => Animated.timing(value, { toValue: 1, duration: 260, ...native }))),
      Animated.parallel([
        Animated.spring(mark, { toValue: 1, friction: 5, tension: 90, ...native }),
        Animated.timing(word, { toValue: 1, duration: 360, delay: 150, easing: Easing.out(Easing.cubic), ...native }),
      ]),
      Animated.delay(520),
    ]).start(() => {
      uncover();
      Animated.timing(fade, { toValue: 0, duration: 260, ...native }).start(() => setDone(true));
    });
  }, [arcs, fade, mark, plane, reduceMotion, spin, word]);

  if (done) return null;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Đang mở Wolfari"
      pointerEvents="auto"
      style={[StyleSheet.absoluteFill, { backgroundColor: BACKGROUND, opacity: fade, alignItems: "center", justifyContent: "center", zIndex: 1000 }]}
    >
      <View style={{ width: 180, height: 180, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
          {ARCS.map((arc, index) => (
            <Animated.View key={arc.color} style={[StyleSheet.absoluteFill, { opacity: arcs[index] }]}>
              <Svg width={180} height={180} viewBox="0 0 80 80">
                <Path d={arc.d} fill="none" stroke={arc.color} strokeWidth={2.4} strokeLinecap="round" />
                <Circle cx={arc.x} cy={arc.y} r={3} fill={arc.color} stroke={BACKGROUND} strokeWidth={1.4} />
              </Svg>
            </Animated.View>
          ))}
        </Animated.View>
        <Animated.View
          style={{
            opacity: mark,
            transform: [
              { scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
              { rotate: mark.interpolate({ inputRange: [0, 1], outputRange: ["-12deg", "0deg"] }) },
            ],
          }}
        >
          <Image source={require("@/assets/brand/logo/wolfari-mark.png")} style={{ width: 116, height: 116 }} contentFit="contain" />
        </Animated.View>
      </View>
      <Animated.View
        style={{
          marginTop: 12,
          opacity: word,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <Image source={require("@/assets/brand/logo/wolfari-wordmark.png")} style={{ height: 36, aspectRatio: 845 / 194 }} contentFit="contain" />
      </Animated.View>
      <View style={{ width: TRACK, height: 24, marginTop: 28 }}>
        <View style={{ position: "absolute", left: 0, right: 0, top: 10, flexDirection: "row", gap: 6 }}>
          {Array.from({ length: 13 }, (_, i) => (
            <View key={i} style={{ width: 8, height: 4, borderRadius: 2, backgroundColor: "rgba(11,103,99,0.18)" }} />
          ))}
        </View>
        <Animated.View
          style={{
            position: "absolute",
            top: 0,
            left: -12,
            opacity: plane.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateX: plane.interpolate({ inputRange: [0, 1], outputRange: [0, TRACK] }) }],
          }}
        >
          <Svg width={24} height={24} viewBox="0 0 48 48">
            <Path d={PLANE_PATH} fill="#1BA6A8" />
          </Svg>
        </Animated.View>
      </View>
    </Animated.View>
  );
}
