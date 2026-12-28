import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Keyboard, useWindowDimensions, View, type TextInputInstance } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";

import { CircleAlert, CircleCheck, Lock, Mail, Ticket, UserRound } from "@/shared/ui/brand-lucide";
import { pendingInvitation } from "@/features/trips/pending-invitation";
import { ApiError } from "@/shared/api/api-client";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { BrushTitle, Button, Callout, CheckRow, Display, EmptyScene, Hand, LinkText, Screen, Text, TextField } from "@/shared/ui";
import { authApi } from "../api/auth.api";
import { authErrorMessage } from "../auth-errors";
import { AuthBack, OrLine, PromptLink } from "../components/auth-parts";
import { footerGlide, Glide } from "../components/glide";
import { RegistrationInfo } from "../components/registration-info";
import { GoogleButton } from "../google/google-button";
import { googleErrorMessage } from "../google/google-errors";
import { googleSignInEnabled, requestGoogleCode } from "../google/google-sign-in";
import { useSession } from "../session/session-provider";
import { validateLogin, validateRegistration, type AuthFieldErrors } from "../validation";

type Mode = "sign-in" | "sign-up";

/** Long enough for the page to be back at its top. */
const HOLD_MS = 600;

const home = () => (pendingInvitation.get() ? ("/invitation" as const) : ("/(tabs)" as const));

/**
 * Sign-in and sign-up on one page. Going from one to the other changes the page in place: the
 * shared fields slide over and keep the email, the rest fades. `start` is the form a route opens with.
 */
export function AuthScreen({ start }: { start: Mode }) {
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const { signIn, signInWith, status, error: sessionError } = useSession();
  const { reduceMotion: still } = useAccessibilityPreferences();
  const { height } = useWindowDimensions();
  const [mode, setMode] = useState(start);
  /** Counts the switches; `held` is the last one whose page may take its own height again. */
  const [switches, setSwitches] = useState(0);
  const [held, setHeld] = useState(0);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  /** Kept apart from `error`: the sign-up page shows it next to the Google button at its top. */
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"form" | "google" | null>(null);
  const loading = busy !== null || status === "loading";
  const submitting = useRef(false);
  const mounted = useRef(true);
  const page = useRef<Animated.ScrollView>(null);
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const confirmationInput = useRef<TextInputInstance>(null);
  const joining = mode === "sign-up";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!switches) return;
    const timer = setTimeout(() => setHeld(switches), HOLD_MS);
    return () => clearTimeout(timer);
  }, [switches]);

  function clearFieldError(field: keyof AuthFieldErrors) {
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError(null);
    setGoogleError(null);
  }

  function show(next: Mode) {
    if (submitting.current) return;
    Keyboard.dismiss();
    page.current?.scrollTo({ y: 0, animated: !still });
    setMode(next);
    setSwitches((count) => count + 1);
    setPassword("");
    setConfirmation("");
    setErrors({});
    setError(null);
    setGoogleError(null);
    setConsentError(false);
    // No route change tells screen readers about the new form.
    AccessibilityInfo.announceForAccessibility(next === "sign-up" ? "Tạo tài khoản" : "Đăng nhập");
  }

  async function submit() {
    if (submitting.current) return;
    const fieldErrors = joining ? validateRegistration(fullName, email, password, confirmation) : validateLogin(email, password);
    setErrors(fieldErrors);
    setConsentError(joining && !consent);
    setError(null);
    setGoogleError(null);
    if (Object.keys(fieldErrors).length || (joining && !consent)) return;
    submitting.current = true;
    setBusy("form");
    Keyboard.dismiss();
    try {
      if (joining) {
        const response = await authApi.register({ full_name: fullName, email, password });
        if (response.message_code !== "REQUEST_ACCEPTED") throw new Error("Unexpected registration response.");
      } else {
        await signIn({ email, password });
      }
      if (mounted.current) {
        setPassword("");
        setConfirmation("");
        // The same 202 answers new and existing emails, so the next step is always the code screen.
        if (joining) router.replace({ pathname: "/verify-email", params: { email: email.trim().toLowerCase(), sent: "1" } });
        else router.replace(home());
      }
    } catch (cause) {
      if (!mounted.current) return;
      if (!joining && cause instanceof ApiError && cause.status === 403 && cause.code === "EMAIL_VERIFICATION_REQUIRED") {
        setPassword("");
        router.replace({ pathname: "/verify-email", params: { email: email.trim().toLowerCase() } });
      } else {
        setError(authErrorMessage(cause));
      }
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(null);
    }
  }

  async function continueWithGoogle() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy("google");
    setErrors({});
    setConsentError(false);
    setError(null);
    setGoogleError(null);
    Keyboard.dismiss();
    try {
      const input = await requestGoogleCode();
      await signInWith(() => authApi.google(input));
      if (mounted.current) router.replace(home());
    } catch (cause) {
      if (mounted.current) setGoogleError(googleErrorMessage(cause));
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(null);
    }
  }

  // The form is not a second landing page for an existing session.
  if (status === "authenticated") return <Redirect href={home()} />;

  return (
    <LayoutAnimationConfig skipEntering>
      <Screen
        gap={joining ? 16 : 18}
        scrollRef={page}
        minHeight={switches === held ? undefined : height * 2}
        footerMotion={still ? undefined : footerGlide}
        footer={
          joining && (
            <>
              <Button label="Tạo tài khoản" loading={busy === "form"} disabled={loading} onPress={() => void submit()} />
              <PromptLink question="Đã có tài khoản?" action="Đăng nhập" disabled={loading} onPress={() => show("sign-in")} />
            </>
          )
        }
      >
        <AuthBack onFallback={joining ? () => show("sign-in") : undefined} />
        {joining ? (
          <Glide key="join-head" still={still} style={{ gap: 16 }}>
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
          </Glide>
        ) : (
          <Glide key="back-head" still={still} style={{ gap: 18 }}>
            <View className="h-[170px] items-center justify-end overflow-hidden rounded-spotlight bg-sun-soft">
              <Hand tone="ink" size={22} rotate={-6} style={{ position: "absolute", left: 14, top: 14, width: 92 }}>
                rất vui gặp lại!
              </Hand>
              <EmptyScene name="trips" size={170} on="sunSoft" style={{ marginBottom: 6 }} />
            </View>
            <View className="gap-2">
              <BrushTitle lead="Chào mừng" mark="trở lại" />
              <Text tone="muted">Chuyến đi của bạn đang chờ.</Text>
            </View>
          </Glide>
        )}

        {!joining && status === "guest" && sessionError && (
          <Callout icon={CircleAlert} tone="warning" live>{sessionError}</Callout>
        )}
        {!joining && notice === "password-updated" && (
          <Glide key="notice" still={still}>
            <Callout icon={CircleCheck} tone="success" live>
              Đã cập nhật mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.
            </Callout>
          </Glide>
        )}

        {!joining && notice === "google-retry" && !error && !googleError && (
          <Glide key="google-retry" still={still}>
            <Callout icon={CircleAlert} tone="sun" live>
              Ứng dụng vừa mở lại nên chưa nhận được kết quả từ Google. Hãy bấm “Tiếp tục với Google” lần nữa.
            </Callout>
          </Glide>
        )}

        {joining && googleSignInEnabled && (
          <Glide key="join-google" still={still} style={{ gap: 12 }}>
            <GoogleButton loading={busy === "google"} disabled={loading} onPress={() => void continueWithGoogle()} />
            <Text size="sm" tone="muted" className="text-center">
              Khi tiếp tục với Google, bạn đồng ý với Điều khoản sử dụng và Chính sách bảo mật của Wolfari.
            </Text>
            <RegistrationInfo />
            {googleError && (
              <Callout icon={CircleAlert} tone="danger" live>
                {googleError}
              </Callout>
            )}
            <OrLine />
          </Glide>
        )}

        {joining && (
          <Glide key="name" still={still}>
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
          </Glide>
        )}
        <Glide key="email" still={still}>
          <TextField
            ref={emailInput}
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
              clearFieldError("email");
            }}
            onSubmitEditing={() => passwordInput.current?.focus()}
          />
        </Glide>
        <Glide key="password" still={still}>
          {/* A new field per form: a shown password is hidden again and autofill asks for the right one. */}
          <TextField
            key={mode}
            ref={passwordInput}
            label="Mật khẩu"
            icon={Lock}
            placeholder={joining ? "8 đến 128 ký tự" : "••••••••"}
            hint={joining ? "Ít nhất 8 ký tự." : undefined}
            value={password}
            editable={!loading}
            error={errors.password}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={joining ? "new-password" : "current-password"}
            textContentType={joining ? "newPassword" : "password"}
            returnKeyType={joining ? "next" : "go"}
            submitBehavior={joining ? "submit" : undefined}
            onSubmitEditing={() => (joining ? confirmationInput.current?.focus() : void submit())}
            onChangeText={(value) => {
              setPassword(value);
              clearFieldError("password");
            }}
          />
        </Glide>
        {joining ? (
          <Glide key="confirmation" still={still} style={{ gap: 16 }}>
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
            <RegistrationInfo />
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
          </Glide>
        ) : (
          <Glide key="forgot" still={still} style={{ marginTop: -12 }}>
            <LinkText label="Quên mật khẩu?" align="end" disabled={loading} onPress={() => router.push("/forgot-password")} />
          </Glide>
        )}
        {(error || (!joining && googleError)) && (
          <Glide key="error" still={still}>
            <Callout icon={CircleAlert} tone="danger" live>
              {error ?? googleError}
            </Callout>
          </Glide>
        )}
        {!joining && (
          <Glide key="sign-in-actions" still={still} style={{ gap: 18 }}>
            <Button label="Đăng nhập" loading={busy === "form"} disabled={loading} onPress={() => void submit()} />
            <OrLine />
            {googleSignInEnabled && <GoogleButton loading={busy === "google"} disabled={loading} onPress={() => void continueWithGoogle()} />}
            <Button label="Nhập mã lời mời" variant="ghost" icon={Ticket} disabled={loading} onPress={() => router.push("/invitation")} />
            <PromptLink question="Chưa có tài khoản?" action="Tạo tài khoản" disabled={loading} onPress={() => show("sign-up")} />
          </Glide>
        )}
      </Screen>
    </LayoutAnimationConfig>
  );
}
