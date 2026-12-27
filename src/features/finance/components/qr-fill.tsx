import { type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";

import { Camera, CircleAlert, ImageUp, QrCode } from "@/shared/ui/brand-lucide";
import { PaymentQrCamera } from "@/features/payments/components/payment-qr-camera";
import { parsePaymentQr, type PaymentQr } from "@/features/payments/model/payment-qr";
import { readQrFromImage } from "@/features/payments/model/qr-image";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { cn } from "@/shared/ui/cn";
import { printedAccountName } from "../printed-account-name";
import { QrPhotoReader, type QrPhotoJob } from "./qr-photo-reader";

type Mode = "menu" | "camera";

/** Long enough for a slow phone; then the person types the name. */
const NAME_TIMEOUT_MS = 20_000;

/**
 * Reads a receiving account's VietQR on device to pre-fill form fields: by camera, or from a picture
 * already on the phone (a screenshot from the bank app). Bank and number are in the code and arrive
 * at once; the name is printed beside it, so it is read from the picture and follows through
 * `onName`. Nothing is stored or sent here; the user still reviews every field before submitting.
 */
export function QrFill({ onRead, onName, onNaming, onBusy, result, disabled = false }: {
  onRead(payment: PaymentQr): string | undefined;
  /** The name found on the picture for this account, some time after `onRead`. */
  onName?(name: string, account: string): void;
  onNaming?(reading: boolean): void;
  /** Holds submission while a code is being scanned. */
  onBusy?(busy: boolean): void;
  /** The account that was read, shown where the person just tapped instead of the two ways to scan. */
  result?: ReactNode;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const [mode, setModeState] = useState<Mode>("menu");
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [picking, setPicking] = useState(false);
  // `qr` marks the code, so the first pass reads only around it; without a name the whole picture follows.
  const [job, setJob] = useState<QrPhotoJob & { account: string }>();
  const jobs = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const setMode = (next: Mode) => { setModeState(next); onBusy?.(next !== "menu"); };
  const name = useCallback((next?: Omit<QrPhotoJob, "id"> & { account: string }) => {
    setJob(next && { ...next, id: ++jobs.current });
    onNaming?.(!!next);
  }, [onNaming]);
  useEffect(() => () => onNaming?.(false), [onNaming]);
  const nameText = useCallback((id: number, text: string) => {
    if (!job || job.id !== id) return;
    const found = printedAccountName(text, job.account);
    if (!found && job.qr) { name({ image: job.image, account: job.account }); return; }
    name(undefined);
    if (found) onName?.(found, job.account);
  }, [job, name, onName]);
  useEffect(() => {
    if (!job) return;
    const timer = setTimeout(() => name(undefined), NAME_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [job, name]);
  function read(value: string, image?: string, qr?: number[]) {
    Keyboard.dismiss();
    const result = parsePaymentQr(value);
    const problem = result.ok ? onRead(result.payment) : result.message;
    if (problem) { setError(problem); setAttempt((n) => n + 1); return; }
    setError(undefined);
    setMode("menu");
    name(result.ok && image && !result.payment.recipientLabel?.trim() ? { image, qr, account: result.payment.account } : undefined);
  }
  async function fromImage() {
    if (picking || disabled) return;
    setPicking(true); onBusy?.(true);
    setError(undefined);
    try {
      const result = await readQrFromImage(true);
      if (result && mounted.current) read(result.data, result.image, result.qr);
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "Không đọc được ảnh QR.");
    } finally { if (mounted.current) { setPicking(false); onBusy?.(false); } }
  }
  return (
    <View className="gap-3 rounded-card border border-border bg-surface p-4">
      <View className="flex-row items-center gap-2">
        <QrCode size={18} color={colors.primary} />
        <Text accessibilityRole="header" className="font-sans-bold text-[15px] text-ink">{result ? "Tài khoản đọc từ mã QR" : "Điền nhanh từ mã QR"}</Text>
      </View>
      {error && <Callout icon={CircleAlert} tone="danger" live>{error}</Callout>}
      <QrPhotoReader job={job} onText={nameText} />
      {result ?? (mode === "menu" ? (
        <View className="flex-row gap-2.5">
          <Tile icon={Camera} title="Quét camera" hint="Quét mã QR nhận tiền đang mở trên máy khác" disabled={disabled || picking} onPress={() => { setError(undefined); setMode("camera"); }} />
          <Tile icon={ImageUp} title="Chọn ảnh QR" hint="Chọn ảnh chụp mã QR có cả tên chủ tài khoản" busy={picking} disabled={disabled} onPress={() => void fromImage()} />
        </View>
      ) : (
        <>
          <PaymentQrCamera key={attempt} onScan={read} readPrintedName />
          <Button label="Đóng camera" size="sm" variant="ghost" onPress={() => setMode("menu")} />
        </>
      ))}
    </View>
  );
}

function Tile({ icon: Glyph, title, hint, busy, disabled, onPress }: { icon: LucideIcon; title: string; hint: string; busy?: boolean; disabled?: boolean; onPress(): void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      className={cn("min-h-14 flex-1 flex-row items-center gap-2.5 rounded-[16px] border border-border bg-surface-muted px-3 py-2.5 active:opacity-70", (disabled || busy) && "opacity-60")}
    >
      <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-primary-soft">
        <Glyph size={18} color={colors.primary} />
      </View>
      <Text numberOfLines={2} className="flex-1 font-sans-semibold text-[14px] text-ink">{busy ? "Đang đọc…" : title}</Text>
    </Pressable>
  );
}
