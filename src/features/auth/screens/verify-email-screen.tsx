import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { ClipboardPaste, Hash } from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentRef, type PropsWithChildren, type Ref } from "react";
import { Keyboard, Linking, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CircleAlert, CircleCheck, Info, Mail } from "@/shared/ui/brand-lucide";
import { pendingInvitation } from "@/features/trips/pending-invitation";
import { ApiError } from "@/shared/api/api-client";
import { apiClient } from "@/shared/api/client";
import { useApi } from "@/shared/api/use-api";
import { getMailpitUrl } from "@/shared/config/mailpit-url";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { BrushTitle, Button, Callout, EmptyScene, FlyIn, Hand, LinkText, Reveal, Screen, Text, TextField, useRiseArrival } from "@/shared/ui";
import { ARRIVAL_MS } from "@/shared/ui/arrival-motion";
import { accountToken, EMAIL_CODE_LENGTH, isEmailCode } from "../account-validation";
import { createAccountApi } from "../api/account.api";
import { authErrorMessage } from "../auth-errors";
import { AuthBack } from "../components/auth-parts";
import { ACCEPTED_MS, CodeField } from "../components/code-field";
import { LetterToFlag } from "../components/letter-to-flag";
import { liftLeft, noteShown, RAISE_MS, strokePainted } from "../letter-scene";
import { useSession } from "../session/session-provider";
import type { Profile } from "../types";
import { useAccountLink } from "../use-account-link";
import { useResendCooldown } from "../use-resend-cooldown";
import { validateLogin } from "../validation";

const publicApi = createAccountApi(apiClient);
const CODE_REJECTED = "Mã chưa đúng hoặc đã hết hạn";
const CODE_HINT = "Kiểm tra email mới nhất; sai 5 lần thì cần gửi lại mã.";
const ART = 184;
const LEAVE_MS = 170;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The parts of the page around the letter, which go before the letter turns into the flag. */
function Leaving({ gone, children }: PropsWithChildren<{ gone: boolean }>) {
  return (
    <Animated.View
      style={{
        gap: 18,
        opacity: gone ? 0 : 1,
        transform: [{ translateY: gone ? -14 : 0 }],
        transitionProperty: ["opacity", "transform"],
        transitionDuration: gone ? LEAVE_MS : 0,
        transitionTimingFunction: "ease-in",
      }}
    >
      {children}
    </Animated.View>
  );
}

function MailArt({ ref }: { ref: Ref<ComponentRef<typeof View>> }) {
  return (
    <View ref={ref} collapsable={false} className="h-[170px] items-center justify-center">
      <EmptyScene name="mail" size={ART} on="background" />
    </View>
  );
}

/**
 * The email is verified. `from` is how far below its place the letter stood on the page before: the
 * letter flies up from there and turns into a flag. Without it the page is simply there.
 */
function Verified({ from, email, message, action, onAction }: { from?: number; email: string; message: string; action: string; onAction: () => void }) {
  const [raising, setRaising] = useState(from !== undefined);
  const clock = useSharedValue(from === undefined ? RAISE_MS : 0);
  const rise = useSharedValue(from === undefined ? 1 : 0);
  const arrival = useRiseArrival(rise);
  useEffect(() => {
    if (from === undefined) return;
    const linear = (duration: number) => ({ duration, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    clock.set(withTiming(RAISE_MS, linear(RAISE_MS)));
    rise.set(withDelay(180, withTiming(1, linear(ARRIVAL_MS)), ReduceMotion.Never));
    const timer = setTimeout(() => setRaising(false), RAISE_MS + 80);
    return () => clearTimeout(timer);
  }, [clock, from, rise]);
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: (from ?? 0) * liftLeft(clock.get()) }] }));
  const note = useDerivedValue(() => noteShown(clock.get()));
  const ink = useDerivedValue(() => strokePainted(clock.get()));
  return (
    <Screen gap={18} arrival={arrival}>
      <Animated.View style={[{ height: 170, alignItems: "center", justifyContent: "center" }, lift]}>
        {raising ? <LetterToFlag clock={clock} size={ART} /> : <EmptyScene name="done" size={ART} on="background" />}
        <Reveal progress={note} style={{ position: "absolute", left: 12, bottom: -6, padding: 12 }}>
          <Hand size={22} rotate={-6}>
            xong rồi!
          </Hand>
        </Reveal>
      </Animated.View>
      <FlyIn>
        <View className="gap-2">
          <BrushTitle lead="Email đã" mark="xác minh" ink={ink} />
          {!!email && <Text tone="muted">{email}</Text>}
        </View>
      </FlyIn>
      <FlyIn>
        <Callout icon={CircleCheck} tone="success" live>
          {message}
        </Callout>
      </FlyIn>
      <FlyIn>
        <Button label={action} onPress={onAction} />
      </FlyIn>
    </Screen>
  );
}

export default function VerifyEmailScreen() {
  const api = useApi();
  const { status, profile, updateProfile } = useSession();
  const params = useLocalSearchParams<{ email?: string; sent?: string }>();
  const mailpit = getMailpitUrl();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAccessibilityPreferences();
  const [input, setInput] = useAccountLink();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string>();
  /** The server refused the code: the field says so and empties itself for the next try. */
  const [rejected, setRejected] = useState(false);
  /** The way to the "verified" page: the boxes turn green, then everything around the letter leaves. */
  const [accepted, setAccepted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [lift, setLift] = useState<number>();
  const art = useRef<ComponentRef<typeof View>>(null);
  const cooldown = useResendCooldown(60, params.sent === "1");
  const locked = useRef(false);
  const knownEmail = profile?.email ?? email;
  const linkMode = manual || !!input;

  useEffect(() => {
    if (!rejected || !code) return;
    const whole = code.length === EMAIL_CODE_LENGTH;
    const timer = setTimeout(() => setCode((now) => (reduceMotion ? "" : now.slice(0, -1))), whole ? 900 : 45);
    return () => clearTimeout(timer);
  }, [code, reduceMotion, rejected]);

  async function after(work: () => Promise<unknown>, withCode = false) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(undefined);
    setRejected(false);
    try {
      await work();
    } catch (cause) {
      const refused = cause instanceof ApiError && cause.status === 400;
      if (refused && withCode) setRejected(true);
      else setError(refused ? `${CODE_REJECTED}. ${CODE_HINT}` : authErrorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function markVerified({ withCode = false, fresh }: { withCode?: boolean; fresh?: Profile } = {}) {
    // Confirmation succeeded even if reloading the profile is temporarily unavailable.
    const reload = fresh ?? (status === "authenticated" ? api.request<Profile>("/me").catch(() => undefined) : undefined);
    if (!reduceMotion) {
      Keyboard.dismiss();
      if (withCode) {
        setAccepted(true);
        await pause(ACCEPTED_MS);
      }
      // The new page starts at its top: the letter begins as far below its place there as it stands now.
      art.current?.measureInWindow((_x, y) => setLift(y - insets.top - 12));
      setLeaving(true);
      await pause(LEAVE_MS);
    }
    setVerified(true);
    setInput("");
    setCode("");
    const next = await reload;
    if (next) updateProfile(next);
  }

  function confirmCode(value = code) {
    const target = knownEmail.trim();
    if (validateLogin(target, "unused").email) {
      setError("Nhập email đã đăng ký.");
      return;
    }
    if (!isEmailCode(value)) {
      setError("Nhập đủ 6 số trong email.");
      return;
    }
    void after(async () => {
      // The last digit is seen in its box before the answer changes the row.
      const seen = reduceMotion ? undefined : pause(280);
      try {
        await publicApi.confirmEmailCode(target, value);
      } finally {
        await seen;
      }
      await markVerified({ withCode: true });
    }, true);
  }

  function confirmLink(value = input) {
    const token = accountToken(value);
    if (!token) {
      setError("Dán liên kết xác minh trong email.");
      return;
    }
    void after(async () => {
      await publicApi.confirmEmail(token);
      await markVerified();
    });
  }

  async function pasteAndConfirm() {
    const text = await Clipboard.getStringAsync().catch(() => "");
    if (!accountToken(text)) {
      setError("Bộ nhớ tạm chưa có liên kết xác minh. Hãy sao chép liên kết trong email trước.");
      return;
    }
    setInput(text);
    confirmLink(text);
  }

  function resend() {
    if (cooldown.left || status === "loading") return;
    if (status !== "authenticated" && validateLogin(knownEmail, "unused").email) {
      setError("Nhập email đã đăng ký.");
      return;
    }
    void after(async () => {
      if (status === "authenticated") await api.account.resendVerification();
      else await publicApi.resendVerification(knownEmail);
      setSent(true);
      setCode("");
      cooldown.start();
    });
  }

  function refreshVerification() {
    void after(async () => {
      const next = await api.request<Profile>("/me");
      if (next.email_verified_at) return markVerified({ fresh: next });
      updateProfile(next);
      setError("Email chưa được xác minh. Nhập mã 6 số trong email rồi bấm Xác minh.");
    });
  }

  const done = verified || (!!profile?.email_verified_at && !input);

  if (done) {
    const authed = status === "authenticated";
    const invitation = authed && !!pendingInvitation.get();
    return (
      <Verified
        from={lift}
        email={knownEmail}
        message={authed ? "Email của tài khoản đã được xác minh." : "Email đã được xác minh. Hãy đăng nhập để tiếp tục."}
        action={authed ? (invitation ? "Tiếp tục lời mời" : "Về tài khoản") : "Đăng nhập"}
        onAction={() => router.replace(authed ? (invitation ? "/invitation" : "/(tabs)/profile") : "/sign-in")}
      />
    );
  }

  return (
    <Screen gap={18}>
      <Leaving gone={leaving}>
        <AuthBack fallback="/sign-in" />
      </Leaving>
      <MailArt ref={art} />
      <Leaving gone={leaving}>
        <View className="gap-2">
          <BrushTitle lead="Kiểm tra" mark="hộp thư" />
          <Text tone="muted">
            {knownEmail ? (
              <>
                Mã 6 số nằm trong email Wolfari vừa gửi tới <Text weight="bold">{knownEmail}</Text>.
              </>
            ) : (
              "Mã 6 số nằm trong email Wolfari vừa gửi cho bạn."
            )}
          </Text>
        </View>

        {error && (
          <Callout icon={CircleAlert} tone="danger" live>
            {error}
          </Callout>
        )}
        {sent && (
          <Callout icon={CircleCheck} tone="success" live>
            Nếu tài khoản đang chờ xác minh, bạn sẽ nhận được mã mới. Hãy kiểm tra cả thư mục thư rác.
          </Callout>
        )}
        {!profile?.email && !params.email && (
          <TextField
            label="Email"
            icon={Mail}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setSent(false);
              setError(undefined);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            editable={!busy}
            maxLength={255}
          />
        )}

        {linkMode ? (
          <>
            <Text size="sm" tone="muted">
              Dán liên kết xác minh từ email (dùng khi email chưa có mã số).
            </Text>
            <Button label="Dán & xác nhận" icon={ClipboardPaste} loading={busy} onPress={() => void pasteAndConfirm()} />
            <TextField
              label="Mã hoặc liên kết xác minh"
              value={input}
              onChangeText={(value) => {
                setInput(value);
                setError(undefined);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
            />
            <Button label="Xác nhận email" variant="secondary" disabled={busy || !input.trim()} onPress={() => confirmLink()} />
            <Button
              label="Nhập mã 6 số"
              variant="ghost"
              icon={Hash}
              disabled={busy}
              onPress={() => {
                setManual(false);
                setInput("");
                setError(undefined);
              }}
            />
          </>
        ) : (
          <>
            <CodeField
              label="Mã xác minh 6 số"
              value={code}
              onChange={(value) => {
                setCode(value);
                setError(undefined);
                setRejected(false);
              }}
              onComplete={confirmCode}
              checking={busy}
              invalid={!!error}
              rejection={rejected ? CODE_REJECTED : undefined}
              accepted={accepted}
            />
            {rejected && (
              <Text size="sm" tone="danger" className="-mt-2">
                {CODE_HINT}
              </Text>
            )}
            <LinkText
              label={cooldown.left ? `Gửi lại mã sau ${cooldown.left} giây` : "Gửi lại mã"}
              disabled={busy || status === "loading" || cooldown.left > 0}
              onPress={resend}
            />
            <Button label="Xác minh" loading={busy} disabled={!isEmailCode(code)} onPress={() => confirmCode()} />
            <Button
              label="Dùng liên kết trong email"
              variant="ghost"
              icon={ClipboardPaste}
              disabled={busy}
              onPress={() => {
                setManual(true);
                setInput("");
                setError(undefined);
              }}
            />
            {status === "authenticated" && <LinkText label="Tôi đã xác minh" disabled={busy} onPress={refreshVerification} />}
          </>
        )}

        {mailpit && (
          <LinkText
            label="Mở hộp thư thử nghiệm"
            disabled={busy}
            onPress={() => {
              Linking.openURL(mailpit).catch(() => setError("Không mở được hộp thư thử nghiệm. Kiểm tra kết nối mạng."));
            }}
          />
        )}
        <Callout icon={Info} tone="info">
          Không thấy email? Kiểm tra thư mục Spam hoặc Quảng cáo.
        </Callout>
      </Leaving>
    </Screen>
  );
}
