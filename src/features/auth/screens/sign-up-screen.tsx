import { Redirect, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, View, type TextInputInstance } from "react-native";

import { CircleAlert, Lock, Mail, UserRound } from "@/shared/ui/brand-lucide";
import { pendingInvitation } from "@/features/trips/pending-invitation";
import { Button, Callout, CheckRow, Display, EmptyScene, Hand, Screen, Text, TextField } from "@/shared/ui";
import { authApi } from "../api/auth.api";
import { authErrorMessage } from "../auth-errors";
import { AuthBack, PromptLink } from "../components/auth-parts";
import { useSession } from "../session/session-provider";
import { validateRegistration, type AuthFieldErrors } from "../validation";

export default function SignUpScreen() {
  const { status } = useSession();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const confirmationInput = useRef<TextInputInstance>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function clearFieldError(field: keyof AuthFieldErrors) {
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError(null);
  }

  async function submit() {
    if (submitting.current) return;
    const fieldErrors = validateRegistration(fullName, email, password, confirmation);
    setErrors(fieldErrors);
    setConsentError(!consent);
    setError(null);
    if (Object.keys(fieldErrors).length || !consent) return;
    submitting.current = true;
    setLoading(true);
    Keyboard.dismiss();
    try {
      const response = await authApi.register({ full_name: fullName, email, password });
      if (response.message_code !== "REQUEST_ACCEPTED") throw new Error("Unexpected registration response.");
      if (mounted.current) {
        setPassword("");
        setConfirmation("");
        // The same 202 answers new and existing emails, so the next step is always the code screen.
        router.replace({ pathname: "/verify-email", params: { email: email.trim().toLowerCase(), sent: "1" } });
      }
    } catch (cause) {
      if (mounted.current) setError(authErrorMessage(cause));
    } finally {
      submitting.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  if (status === "authenticated") return <Redirect href={pendingInvitation.get() ? "/invitation" : "/(tabs)"} />;

  return (
    <Screen
      gap={16}
      footer={
        <>
          <Button label="Tạo tài khoản" loading={loading} onPress={() => void submit()} />
          <PromptLink question="Đã có tài khoản?" action="Đăng nhập" disabled={loading} onPress={() => router.replace("/sign-in")} />
        </>
      }
    >
      <AuthBack fallback="/sign-in" />
      <View className="gap-1.5">
        <Display className="text-center">Tạo tài khoản</Display>
        <Text tone="muted" className="text-center">
          Miễn phí cho cả nhóm, không cần thẻ.
        </Text>
      </View>
      <View className="flex-row items-center gap-3 rounded-spotlight bg-accent-soft px-5 py-3">
        <EmptyScene name="invite" size={116} on="accentSoft" />
        <Hand size={20} rotate={-2} style={{ flex: 1 }}>
          rủ cả nhóm vào chung một chuyến đi
        </Hand>
      </View>

      <TextField
        label="Họ và tên"
        icon={UserRound}
        placeholder="Nguyễn Minh Anh"
        value={fullName}
        editable={!loading}
        error={errors.full_name}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        maxLength={150}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailInput.current?.focus()}
        onChangeText={(value) => {
          setFullName(value);
          clearFieldError("full_name");
        }}
      />
      <TextField
        ref={emailInput}
        label="Email"
        icon={Mail}
        placeholder="name@example.com"
        value={email}
        editable={!loading}
        error={errors.email}
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        maxLength={255}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordInput.current?.focus()}
        onChangeText={(value) => {
          setEmail(value);
          clearFieldError("email");
        }}
      />
      <TextField
        ref={passwordInput}
        label="Mật khẩu"
        icon={Lock}
        placeholder="8 đến 128 ký tự"
        hint="Ít nhất 8 ký tự."
        value={password}
        editable={!loading}
        error={errors.password}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmationInput.current?.focus()}
        onChangeText={(value) => {
          setPassword(value);
          clearFieldError("password");
        }}
      />
      <TextField
        ref={confirmationInput}
        label="Nhập lại mật khẩu"
        icon={Lock}
        placeholder="Nhập lại mật khẩu"
        value={confirmation}
        editable={!loading}
        error={errors.confirm_password}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        onChangeText={(value) => {
          setConfirmation(value);
          clearFieldError("confirm_password");
        }}
      />
      <CheckRow
        checked={consent}
        onChange={(value) => {
          setConsent(value);
          setConsentError(false);
        }}
        label="Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật của Wolfari."
        disabled={loading}
      />
      {consentError && (
        <Text accessibilityRole="alert" size="sm" tone="danger" weight="medium">
          Vui lòng đồng ý với điều khoản trước khi tạo tài khoản.
        </Text>
      )}
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
    </Screen>
  );
}
