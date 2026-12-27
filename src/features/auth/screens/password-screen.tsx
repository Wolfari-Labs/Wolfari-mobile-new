import { router, useLocalSearchParams } from "expo-router";
import { Hash, ShieldCheck } from "lucide-react-native";
import { useRef, useState } from "react";
import { View } from "react-native";

import { CircleAlert, CircleCheck, Link2, Lock, Mail } from "@/shared/ui/brand-lucide";
import { ApiError } from "@/shared/api/api-client";
import { apiClient } from "@/shared/api/client";
import { useApi } from "@/shared/api/use-api";
import { BrushTitle, Button, Callout, EmptyScene, Heading, LinkText, Screen, Text, TextField, TopBar } from "@/shared/ui";
import { cn } from "@/shared/ui/cn";
import { accountToken, isEmailCode, passwordError } from "../account-validation";
import { createAccountApi } from "../api/account.api";
import { authErrorMessage } from "../auth-errors";
import { AuthBack, PromptLink } from "../components/auth-parts";
import { CodeField } from "../components/code-field";
import { AuthGate } from "../session/auth-gate";
import { useSession } from "../session/session-provider";
import { useAccountLink } from "../use-account-link";
import { useResendCooldown } from "../use-resend-cooldown";
import { validateLogin } from "../validation";

const publicApi = createAccountApi(apiClient);

/** Rough strength, only to guide the user; the server rule is 8–128 characters. */
function strength(password: string): { score: number; label: string } {
  if (!password) return { score: 0, label: "" };
  const length = [...password].length;
  let score = length >= 8 ? 1 : 0;
  if (length >= 12) score += 1;
  if (/[a-zA-Z]/.test(password) && /\d/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password) || /[A-Z]/.test(password)) score += 1;
  return { score, label: ["Quá ngắn", "Yếu", "Trung bình", "Khá mạnh", "Mạnh"][score] };
}

function StrengthMeter({ password }: { password: string }) {
  const { score, label } = strength(password);
  if (!password) return null;
  return (
    <View className="-mt-2 gap-1.5" accessible accessibilityLabel={`Độ mạnh mật khẩu: ${label}`}>
      <View className="flex-row gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <View key={step} className={cn("h-[5px] flex-1 rounded-full", step <= score ? (score >= 3 ? "bg-primary" : "bg-warning") : "bg-surface-sunken")} />
        ))}
      </View>
      <Text size="sm" weight="semibold" className={score >= 3 ? "text-primary-soft-foreground" : "text-warning"}>
        {label}
      </Text>
    </View>
  );
}

export default function PasswordScreen({ mode }: { mode: "request" | "reset" | "change" }) {
  const api = useApi();
  const { clearLocalSession, status } = useSession();
  const params = useLocalSearchParams<{ email?: string; sent?: string }>();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [code, setCode] = useState("");
  const [token, setToken] = useAccountLink();
  const [manualLink, setManualLink] = useState(false);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const [finished, setFinished] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const cooldown = useResendCooldown(60, params.sent === "1");
  const locked = useRef(false);
  const linkMode = mode === "reset" && (manualLink || !!token);
  const editable = !busy && !uncertain && !finished;

  async function requestCode(target: string) {
    await publicApi.requestReset(target);
    cooldown.start();
  }

  function clearSecrets() {
    setCurrent("");
    setPassword("");
    setConfirmation("");
    setToken("");
    setCode("");
  }

  async function submit() {
    if (locked.current || uncertain || finished) return;
    const invalidEmail = mode === "request" || (mode === "reset" && !linkMode) ? validateLogin(email, "unused").email : undefined;
    if (invalidEmail) {
      setError(invalidEmail);
      return;
    }
    if (mode === "reset" && !linkMode && !isEmailCode(code)) {
      setError("Nhập đủ 6 số trong email khôi phục.");
      return;
    }
    const parsed = accountToken(token);
    if (linkMode && !parsed) {
      setError("Dán liên kết đặt lại mật khẩu trong email.");
      return;
    }
    if (mode !== "request") {
      const invalid = passwordError(password, confirmation);
      if (invalid) {
        setError(invalid);
        return;
      }
    }
    if (mode === "change" && !current) {
      setError("Nhập mật khẩu hiện tại.");
      return;
    }
    locked.current = true;
    setBusy(true);
    setError(undefined);
    let passwordSaved = false;
    try {
      if (mode === "request") {
        // The same 202 answers every email, so always continue to the code step.
        await requestCode(email);
        router.push({ pathname: "/reset-password", params: { email: email.trim().toLowerCase(), sent: "1" } });
        return;
      }
      if (mode === "reset") {
        if (linkMode) await publicApi.resetPassword(parsed!, password);
        else await publicApi.resetPasswordWithCode(email, code, password);
      } else await api.account.changePassword(current, password);
      passwordSaved = true;
      clearSecrets();
      setFinished(true);
      // Both backend operations revoke every session, including this device.
      await clearLocalSession();
      router.replace({ pathname: "/sign-in", params: { notice: "password-updated" } });
    } catch (cause) {
      // A timeout, broken response or server error can arrive after the write.
      // Password changes have no idempotency key; never offer a blind retry.
      if (mode !== "request" && (!(cause instanceof ApiError) || cause.status === 0 || cause.status >= 500 || cause.code === "INVALID_RESPONSE")) {
        setUncertain(true);
        clearSecrets();
        setError(
          passwordSaved
            ? "Mật khẩu đã đổi trên máy chủ nhưng chưa xóa xong phiên trên thiết bị. Chọn đến trang đăng nhập để thử dọn phiên lại."
            : "Chưa xác định được mật khẩu đã đổi hay chưa. Hãy thử đăng nhập bằng mật khẩu mới; nếu không được, yêu cầu mã khôi phục mới. Không gửi lại yêu cầu đổi mật khẩu.",
        );
        return;
      }
      setError(
        mode === "change" && cause instanceof ApiError && cause.reason === "PASSWORD_NOT_SET"
          ? "Tài khoản này đăng nhập bằng Google nên chưa có mật khẩu. Để đặt mật khẩu, hãy đăng xuất rồi chọn “Quên mật khẩu?”."
          : mode === "change" && cause instanceof ApiError && cause.status === 401
          ? "Mật khẩu hiện tại chưa đúng hoặc phiên đăng nhập đã hết hạn."
          : mode === "reset" && cause instanceof ApiError && cause.status === 400
            ? linkMode
              ? "Liên kết đã hết hạn, đã dùng hoặc mật khẩu chưa hợp lệ. Hãy yêu cầu mã mới nếu cần."
              : "Mã chưa đúng hoặc đã hết hạn. Kiểm tra email mới nhất; sai 5 lần thì cần gửi lại mã."
            : authErrorMessage(cause),
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function resend() {
    if (locked.current) return;
    const invalid = validateLogin(email, "unused").email;
    if (invalid) {
      setError(invalid);
      return;
    }
    locked.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await requestCode(email);
      setResent(true);
      setCode("");
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  // Keep the completed flow mounted during local cleanup; a surrounding AuthGate
  // would race the success navigation and replace its sign-in notice.
  if (mode === "change" && status !== "authenticated" && !finished) return <AuthGate>{null}</AuthGate>;

  const emailField = (
    <TextField
      label="Email"
      icon={Mail}
      placeholder="name@example.com"
      value={email}
      onChangeText={(value) => {
        setEmail(value);
        setError(undefined);
      }}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="email-address"
      autoComplete="email"
      editable={editable}
      maxLength={255}
    />
  );
  const sentTo = email.trim();

  const intro =
    mode === "request" ? (
      <>
        <AuthBack fallback="/sign-in" />
        <EmptyScene name="lock" size={170} on="background" style={{ alignSelf: "center", marginTop: 4 }} />
        <View className="gap-2.5">
          <BrushTitle lead="Quên mật khẩu?" mark="Lấy lại" tail="trong một phút." size={30} />
          <Text tone="muted">Nhập email bạn đã đăng ký. Wolfari sẽ gửi mã khôi phục 6 số.</Text>
        </View>
      </>
    ) : mode === "reset" ? (
      <>
        <AuthBack fallback="/forgot-password" />
        <View className="gap-2">
          <BrushTitle lead="Đặt" mark="mật khẩu mới" />
          <Text tone="muted">
            {linkMode ? "Dán liên kết trong email rồi chọn mật khẩu mới." : "Nhập mã trong email mới nhất rồi chọn mật khẩu mới."}
          </Text>
        </View>
        {!linkMode && params.sent === "1" && !!sentTo && (
          <Callout icon={Mail} tone="primary">
            Nếu <Text weight="bold" className="text-primary-soft-foreground">{sentTo}</Text> có tài khoản Wolfari, mã 6 số đang trên đường tới.
          </Callout>
        )}
      </>
    ) : (
      <>
        <TopBar title="Đổi mật khẩu" />
        <Heading>Đổi mật khẩu</Heading>
        <Text tone="muted">Mật khẩu mới cần từ 8 đến 128 ký tự.</Text>
      </>
    );

  const footer =
    mode === "request" ? undefined : (
      <>
        <Button label="Lưu mật khẩu mới" loading={busy} disabled={uncertain || finished} onPress={() => void submit()} />
        {uncertain && (
          <Button
            label="Đến trang đăng nhập"
            variant="secondary"
            onPress={() => {
              setFinished(true);
              clearLocalSession()
                .then(() => router.replace("/sign-in"))
                .catch((cause) => {
                  setFinished(false);
                  setError(authErrorMessage(cause));
                });
            }}
          />
        )}
      </>
    );

  return (
    <Screen gap={18} footer={footer}>
      {intro}
      {error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {error}
        </Callout>
      )}
      {resent && (
        <Callout icon={CircleCheck} tone="success" live>
          Đã gửi lại mã. Mã cũ không còn dùng được; kiểm tra cả thư mục thư rác.
        </Callout>
      )}

      {mode === "request" ? (
        <>
          {emailField}
          <Button label="Gửi mã khôi phục" loading={busy} onPress={() => void submit()} />
          <LinkText
            label="Tôi đã có mã khôi phục"
            disabled={busy}
            onPress={() => router.push({ pathname: "/reset-password", params: sentTo ? { email: sentTo.toLowerCase() } : {} })}
          />
          <PromptLink question="Nhớ ra rồi?" action="Đăng nhập" disabled={busy} onPress={() => router.replace("/sign-in")} />
        </>
      ) : (
        <>
          {mode === "reset" && !linkMode && (
            <>
              {!params.email && emailField}
              <CodeField
                label="Mã khôi phục 6 số"
                value={code}
                onChange={(value) => {
                  setCode(value);
                  setError(undefined);
                }}
                editable={editable}
                invalid={!!error}
              />
            </>
          )}
          {linkMode && (
            <TextField
              label="Mã hoặc liên kết đặt lại mật khẩu"
              icon={Link2}
              value={token}
              onChangeText={setToken}
              autoCapitalize="none"
              autoCorrect={false}
              editable={editable}
            />
          )}
          {mode === "change" && (
            <TextField
              label="Mật khẩu hiện tại"
              icon={Lock}
              value={current}
              onChangeText={setCurrent}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              editable={editable}
            />
          )}
          <TextField
            label="Mật khẩu mới"
            icon={Lock}
            placeholder="8 đến 128 ký tự"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            editable={editable}
          />
          <StrengthMeter password={password} />
          <TextField
            label="Nhập lại mật khẩu mới"
            icon={Lock}
            value={confirmation}
            onChangeText={setConfirmation}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            editable={editable}
          />
          <Callout icon={ShieldCheck} tone="sun">
            Sau khi lưu, tài khoản sẽ được đăng xuất khỏi mọi thiết bị. Bạn cần đăng nhập lại bằng mật khẩu mới.
          </Callout>
          {mode === "reset" && !linkMode && (
            <LinkText
              label={cooldown.left ? `Gửi lại mã sau ${cooldown.left} giây` : "Gửi lại mã"}
              disabled={busy || cooldown.left > 0 || uncertain || finished}
              onPress={() => void resend()}
            />
          )}
          {mode === "reset" && (
            <Button
              label={linkMode ? "Nhập mã 6 số" : "Dùng liên kết trong email"}
              variant="ghost"
              icon={linkMode ? Hash : Link2}
              disabled={busy || uncertain || finished}
              onPress={() => {
                setManualLink(!linkMode);
                setToken("");
                setError(undefined);
              }}
            />
          )}
        </>
      )}
    </Screen>
  );
}
