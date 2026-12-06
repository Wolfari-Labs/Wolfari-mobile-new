import { useRef } from "react";
import { Pressable, Text, TextInput, View, type TextInputInstance } from "react-native";

import { cn } from "@/shared/ui/cn";
import { EMAIL_CODE_LENGTH, emailCodeInput } from "../account-validation";

/**
 * One real input (so paste, SMS/email autofill and screen readers work) drawn as six boxes.
 * Calls onComplete once the sixth digit arrives.
 */
export function CodeField({ label, value, onChange, onComplete, editable = true, invalid = false }: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  editable?: boolean;
  invalid?: boolean;
}) {
  const input = useRef<TextInputInstance>(null);
  const digits = value.split("");
  const active = Math.min(digits.length, EMAIL_CODE_LENGTH - 1);
  return (
    <View className="gap-1.5">
      <Text className="font-sans-semibold text-[14px] text-foreground">{label}</Text>
      <Pressable accessible={false} onPress={() => input.current?.focus()} className="flex-row gap-2">
        {Array.from({ length: EMAIL_CODE_LENGTH }, (_, index) => (
          <View
            key={index}
            className={cn(
              "h-14 flex-1 items-center justify-center rounded-md bg-surface",
              invalid ? "border-2 border-danger" : index === active && editable ? "border-2 border-primary" : "border border-input",
            )}
          >
            <Text style={{ fontVariant: ["tabular-nums"] }} className="font-sans-extrabold text-[24px] text-ink">
              {digits[index] ?? ""}
            </Text>
          </View>
        ))}
        <TextInput
          ref={input}
          accessibilityLabel={label}
          value={value}
          editable={editable}
          onChangeText={(text) => {
            const code = emailCodeInput(text);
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
    </View>
  );
}
