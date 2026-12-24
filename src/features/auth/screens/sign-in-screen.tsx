import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, View, type TextInputInstance } from "react-native";

import { CircleCheck, CircleAlert, Lock, Mail, Ticket } from "@/shared/ui/brand-lucide";
import { pendingInvitation } from "@/features/trips/pending-invitation";
import { ApiError } from "@/shared/api/api-client";
import { Button, Callout, Display, EmptyScene, Hand, LinkText, Mark, Screen, Text, TextField } from "@/shared/ui";
import { authErrorMessage } from "../auth-errors";
import { AuthBack, OrLine, PromptLink } from "../components/auth-parts";
import { useSession } from "../session/session-provider";
import { validateLogin, type AuthFieldErrors } from "../validation";

const home = () => (pendingInvitation.get() ? ("/invitation" as const) : ("/(tabs)" as const));

export default function SignInScreen() {
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const { signIn, status } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const passwordInput = useRef<TextInputInstance>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit() {
    if (submitting.current) return;
    const fieldErrors = validateLogin(email, password);
    setErrors(fieldErrors);
    setError(null);
    if (Object.keys(fieldErrors).length) return;
    submitting.current = true;
    setLoading(true);
    Keyboard.dismiss();
    try {
      await signIn({ email, password });
      if (mounted.current) {
        setPassword("");
        router.replace(home());
      }
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof ApiError && cause.status === 403 && cause.code === "EMAIL_VERIFICATION_REQUIRED") {
        setPassword("");
        router.replace({ pathname: "/verify-email", params: { email: email.trim().toLowerCase() } });
      } else {
        setError(authErrorMessage(cause));
      }
    } finally {
      submitting.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  // The form is not a second landing page for an existing session.
  if (status === "authenticated") return <Redirect href={home()} />;

  return (
    <Screen gap={18}>
      <AuthBack />
      <View className="h-[170px] items-center justify-end overflow-hidden rounded-spotlight bg-sun-soft">
        <Hand tone="ink" size={22} rotate={-6} style={{ position: "absolute", left: 14, top: 14, width: 92 }}>
          rất vui gặp lại!
        </Hand>
        <EmptyScene name="trips" size={170} on="sunSoft" style={{ marginBottom: 6 }} />
      </View>
      <View className="gap-2">
        <Display>
          Chào mừng <Mark>trở lại</Mark>
        </Display>
        <Text tone="muted">Chuyến đi của bạn đang chờ.</Text>
      </View>

      {notice === "password-updated" && (
        <Callout icon={CircleCheck} tone="success" live>
          Đã cập nhật mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.
        </Callout>
      )}

      <TextField
        label="Email"
        icon={Mail}
        placeholder="name@example.com"
        value={email}
        editable={!loading}
        error={errors.email}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        submitBehavior="submit"
        maxLength={255}
        onChangeText={(value) => {
          setEmail(value);
          setErrors((current) => ({ ...current, email: undefined }));
          setError(null);
        }}
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <TextField
        ref={passwordInput}
        label="Mật khẩu"
        icon={Lock}
        placeholder="••••••••"
        value={password}
        editable={!loading}
        error={errors.password}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        onChangeText={(value) => {
          setPassword(value);
          setErrors((current) => ({ ...current, password: undefined }));
          setError(null);
        }}
      />
      <LinkText label="Quên mật khẩu?" align="end" className="-mt-3" disabled={loading} onPress={() => router.push("/forgot-password")} />
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
      <Button label="Đăng nhập" loading={loading} onPress={() => void submit()} />
      <OrLine />
      <Button label="Nhập mã lời mời" variant="ghost" icon={Ticket} disabled={loading} onPress={() => router.push("/invitation")} />
      <PromptLink question="Chưa có tài khoản?" action="Tạo tài khoản" disabled={loading} onPress={() => router.replace("/sign-up")} />
    </Screen>
  );
}
