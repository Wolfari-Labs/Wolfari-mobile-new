import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { CircleAlert, CircleCheck, ClipboardPaste, Hash, Info, Mail, MailOpen } from "lucide-react-native";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";

import { pendingInvitation } from "@/features/trips/pending-invitation";
import { ApiError } from "@/shared/api/api-client";
import { apiClient } from "@/shared/api/client";
import { useApi } from "@/shared/api/use-api";
import { getMailpitUrl } from "@/shared/config/mailpit-url";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button, Callout, Display, Hand, LinkText, Mark, Screen, Text, TextField, Wolfi } from "@/shared/ui";
import { accountToken, isEmailCode } from "../account-validation";
import { createAccountApi } from "../api/account.api";
import { authErrorMessage } from "../auth-errors";
import { AuthBack } from "../components/auth-parts";
import { CodeField } from "../components/code-field";
import { useSession } from "../session/session-provider";
import type { Profile } from "../types";
import { useAccountLink } from "../use-account-link";
import { useResendCooldown } from "../use-resend-cooldown";
import { validateLogin } from "../validation";

const publicApi = createAccountApi(apiClient);
const CODE_REJECTED = "Mã chưa đúng hoặc đã hết hạn. Kiểm tra email mới nhất; sai 5 lần thì cần gửi lại mã.";

/** Envelope card leaning behind Wolfi. */
function MailArt({ done }: { done: boolean }) {
  const { colors } = useTheme();
  return (
    <View className="h-[170px] items-center">
      <View
        style={{ transform: [{ rotate: "-5deg" }], top: 30 }}
        className="absolute h-[116px] w-[170px] items-center justify-center rounded-[18px] border border-border bg-surface"
      >
        {done ? <MailOpen size={54} color={colors.primary} strokeWidth={1.6} /> : <Mail size={54} color={colors.accentSoftForeground} strokeWidth={1.6} />}
      </View>
      <Wolfi pose="happy" size={104} style={{ position: "absolute", right: 36, bottom: -6 }} />
      {done && (
        <Hand size={22} rotate={-6} style={{ position: "absolute", left: 24, bottom: 6 }}>
          xong rồi!
        </Hand>
      )}
    </View>
  );
}

export default function VerifyEmailScreen() {
  const api = useApi();
  const { status, profile, updateProfile } = useSession();
  const params = useLocalSearchParams<{ email?: string; sent?: string }>();
  const mailpit = getMailpitUrl();
  const [input, setInput] = useAccountLink();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string>();
  const cooldown = useResendCooldown(60, params.sent === "1");
  const locked = useRef(false);
  const knownEmail = profile?.email ?? email;
  const linkMode = manual || !!input;

  async function after(work: () => Promise<unknown>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 400 ? CODE_REJECTED : authErrorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function markVerified() {
    setVerified(true);
    setInput("");
    setCode("");
    if (status === "authenticated") {
      // Confirmation succeeded even if reloading the profile is temporarily unavailable.
      try {
        updateProfile(await api.request<Profile>("/me"));
      } catch {
        /* refreshed on next login */
      }
    }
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
      await publicApi.confirmEmailCode(target, value);
      await markVerified();
    });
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
    void after(async () => {
      await api.account.resendVerification();
      setSent(true);
      setCode("");
      cooldown.start();
    });
  }

  function refreshVerification() {
    void after(async () => {
      const next = await api.request<Profile>("/me");
      updateProfile(next);
      if (next.email_verified_at) setVerified(true);
      else setError("Email chưa được xác minh. Nhập mã 6 số trong email rồi bấm Xác minh.");
    });
  }

  const done = verified || (!!profile?.email_verified_at && !input);

  if (done) {
    const authed = status === "authenticated";
    const invitation = authed && !!pendingInvitation.get();
    return (
      <Screen gap={18}>
        <MailArt done />
        <View className="gap-2">
          <Display>
            Email đã <Mark>xác minh</Mark>
          </Display>
          {!!knownEmail && <Text tone="muted">{knownEmail}</Text>}
        </View>
        <Callout icon={CircleCheck} tone="success" live>
          {profile?.email_verified_at ? "Email của tài khoản đã được xác minh." : "Email đã được xác minh. Hãy đăng nhập để tiếp tục."}
        </Callout>
        <Button
          label={authed ? (invitation ? "Tiếp tục lời mời" : "Về tài khoản") : "Đăng nhập"}
          onPress={() => router.replace(authed ? (invitation ? "/invitation" : "/(tabs)/profile") : "/sign-in")}
        />
      </Screen>
    );
  }

  return (
    <Screen gap={18}>
      <AuthBack fallback="/sign-in" />
      <MailArt done={false} />
      <View className="gap-2">
        <Display>
          Kiểm tra <Mark>hộp thư</Mark>
        </Display>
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
          Đã gửi lại mã. Mã cũ không còn dùng được; kiểm tra cả thư mục thư rác.
        </Callout>
      )}
      {!profile?.email && !params.email && (
        <TextField
          label="Email"
          icon={Mail}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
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
            }}
            onComplete={confirmCode}
            editable={!busy}
            invalid={!!error}
          />
          {status === "authenticated" ? (
            <LinkText
              label={cooldown.left ? `Gửi lại mã sau ${cooldown.left} giây` : "Gửi lại mã"}
              disabled={busy || cooldown.left > 0}
              onPress={resend}
            />
          ) : (
            <LinkText label="Đăng nhập để gửi lại mã" disabled={busy} onPress={() => router.push("/sign-in")} />
          )}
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
    </Screen>
  );
}
