import { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View, type TextInputInstance } from "react-native";
import Animated, { cubicBezier, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";

import { easeBack } from "@/features/shell/model/page-flight";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { fonts, radii } from "@/shared/theme/tokens";
import { cn } from "@/shared/ui/cn";
import { EMAIL_CODE_LENGTH, emailCodeInput } from "../account-validation";

const GAP = 8;
const BOX = 56;
const SOFT = cubicBezier(0.2, 0.8, 0.3, 1);
/** From the right code until every box has turned green and hopped. */
export const ACCEPTED_MS = 620;
const timing = (duration: number, easing = Easing.linear) => ({ duration, easing, reduceMotion: ReduceMotion.Never });

/** A digit that pops up into its box. `wait` puts the digits of a pasted code one after another. */
function Digit({ text, color, wait, still }: { text: string; color: string; wait: number; still: boolean }) {
  const clock = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) clock.set(withDelay(wait, withTiming(1, timing(260)), ReduceMotion.Never));
    // Only the arrival of the digit plays this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pop = useAnimatedStyle(() => {
    const t = easeBack(clock.get());
    return { opacity: Math.min(1, clock.get() * 2.5), transform: [{ translateY: (1 - t) * 14 }, { scale: 0.5 + 0.5 * t }] };
  });
  return <Animated.Text style={[{ fontFamily: fonts.extrabold, fontSize: 24, color, fontVariant: ["tabular-nums"] }, pop]}>{text}</Animated.Text>;
}

function Box({ index, text, wait, wrong, accepted, still }: { index: number; text: string; wait: number; wrong: boolean; accepted: boolean; still: boolean }) {
  const { colors } = useTheme();
  const y = useSharedValue(0);
  const delay = index * 50;
  useEffect(() => {
    if (accepted && !still) y.set(withDelay(delay, withSequence(withTiming(-8, timing(150, Easing.out(Easing.quad))), withTiming(0, timing(150, Easing.in(Easing.quad)))), ReduceMotion.Never));
  }, [accepted, delay, still, y]);
  const hop = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          height: BOX,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radii.md,
          borderWidth: wrong || accepted ? 2 : 1,
          borderColor: accepted ? colors.success : wrong ? colors.danger : colors.input,
          backgroundColor: accepted ? colors.successSoft : wrong ? colors.dangerSoft : colors.surface,
          transitionProperty: ["backgroundColor", "borderColor"],
          transitionDuration: still ? 0 : 200,
          transitionDelay: accepted && !still ? delay : 0,
        },
        hop,
      ]}
    >
      {!!text && <Digit key={text} text={text} color={accepted ? colors.success : colors.ink} wait={wait} still={still} />}
    </Animated.View>
  );
}

/**
 * One real input (so paste, SMS/email autofill and screen readers work) drawn as six boxes with a
 * ring that slides to the next one. Calls onComplete once the sixth digit arrives.
 */
export function CodeField({ label, value, onChange, onComplete, editable = true, checking = false, invalid = false, rejection, accepted = false }: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  editable?: boolean;
  /** The code is on its way to the server: typing is ignored but the keyboard stays up. */
  checking?: boolean;
  invalid?: boolean;
  /** Said in place of the label after a wrong code; the row shakes when it appears. */
  rejection?: string;
  accepted?: boolean;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const input = useRef<TextInputInstance>(null);
  const [row, setRow] = useState(0);
  const digits = value.split("");
  const active = Math.min(digits.length, EMAIL_CODE_LENGTH - 1);
  const box = (row - GAP * (EMAIL_CODE_LENGTH - 1)) / EMAIL_CODE_LENGTH;

  // Where the digits that came last begin, so a pasted code fills the boxes from left to right.
  const [typed, setTyped] = useState({ value, from: value.length });
  if (typed.value !== value) setTyped({ value, from: value.startsWith(typed.value) ? typed.value.length : 0 });

  const x = useSharedValue(0);
  const rejected = !!rejection;
  useEffect(() => {
    if (!rejected || reduceMotion) return;
    x.set(withSequence(...[-9, 8, -6, 4, -2, 0].map((to) => withTiming(to, timing(380 / 6, Easing.inOut(Easing.quad))))));
  }, [rejected, reduceMotion, x]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  // After a refused code the digits leave by themselves; the boxes calm down once they are gone.
  const wrong = rejected ? digits.length > 0 : invalid;
  const ring = editable && !wrong && !accepted && row > 0;
  return (
    <View className="gap-1.5">
      <Text accessibilityLiveRegion="polite" role={rejected ? "alert" : undefined} className={cn("font-sans-semibold text-[14px]", rejected ? "text-danger" : "text-foreground")}>
        {rejection ?? label}
      </Text>
      <Animated.View style={shake}>
        <Pressable accessible={false} onPress={() => input.current?.focus()} onLayout={(event) => setRow(event.nativeEvent.layout.width)} className="flex-row gap-2">
          {Array.from({ length: EMAIL_CODE_LENGTH }, (_, index) => (
            <Box
              key={index}
              index={index}
              text={digits[index] ?? ""}
              wait={Math.max(0, index - typed.from) * 45}
              wrong={wrong}
              accepted={accepted}
              still={reduceMotion}
            />
          ))}
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: box,
              height: BOX,
              borderRadius: radii.md,
              borderWidth: 2,
              borderColor: colors.primary,
              opacity: ring ? 1 : 0,
              transform: [{ translateX: active * (box + GAP) }],
              transitionProperty: ["transform", "opacity"],
              transitionDuration: reduceMotion ? 0 : 200,
              transitionTimingFunction: SOFT,
            }}
          />
          <TextInput
            ref={input}
            accessibilityLabel={label}
            value={value}
            editable={editable}
            onChangeText={(text) => {
              if (checking || accepted) return;
              // A digit typed after a refused code starts the next one.
              const code = emailCodeInput(rejected && text.length > value.length ? text.slice(value.length) : text);
              onChange(code);
              if (code.length === EMAIL_CODE_LENGTH && code !== value) onComplete?.(code);
            }}
            keyboardType="number-pad"
            inputMode="numeric"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={EMAIL_CODE_LENGTH + 2}
            caretHidden
            selectionColor="transparent"
            style={{ position: "absolute", inset: 0, opacity: 0.01, color: "transparent" }}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
}
