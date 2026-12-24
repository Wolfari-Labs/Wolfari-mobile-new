import { type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { QrPhotoReader } from "./qr-photo-reader";

type Mode = "menu" | "camera";

/**
 * Reads a receiving account's VietQR on device to pre-fill form fields: by camera, or from a picture
 * already on the phone (a screenshot from the bank app). Nothing is stored or sent here; the user
 * still reviews every field before submitting.
 */
export function QrFill({ onRead, onBusy, disabled = false }: {
  onRead(payment: PaymentQr, nameFromPhoto?: boolean): string | undefined;
  /** Holds submission while a scan or photo is being processed. */
  onBusy?(busy: boolean): void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const [mode, setModeState] = useState<Mode>("menu");
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [picking, setPicking] = useState(false);
  // `qr` marks the code so the first pass skips it; a pass without it follows if no name came out.
  const [photo, setPhoto] = useState<{ image: string; qr?: number[] }>();
  const shown = useRef<{ image: string; qr?: number[] } | undefined>(undefined);
  const show = useCallback((next?: { image: string; qr?: number[] }) => { shown.current = next; setPhoto(next); }, []);
  const pending = useRef<PaymentQr | undefined>(undefined);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; pending.current = undefined; }; }, []);
  const setMode = (next: Mode) => { setModeState(next); onBusy?.(next !== "menu"); };
  const finishPhoto = useCallback((text: string, retry = true) => {
    const payment = pending.current;
    if (!payment) return;
    const name = printedAccountName(text, payment.account);
    const current = shown.current;
    if (!name && retry && current?.qr) { show({ image: current.image }); return; }
    pending.current = undefined;
    const problem = onRead({ ...payment, recipientLabel: name }, !!name);
    show(undefined); setError(problem); onBusy?.(false);
  }, [onRead, onBusy, show]);
  useEffect(() => {
    if (!photo) return;
    const timer = setTimeout(() => finishPhoto("", false), 45_000);
    return () => clearTimeout(timer);
  }, [photo, finishPhoto]);
  function read(value: string, image?: string, qr?: number[]) {
    Keyboard.dismiss();
    const result = parsePaymentQr(value);
    if (result.ok && !result.payment.recipientLabel?.trim() && image) {
      pending.current = result.payment;
      setModeState("menu"); setError(undefined); show({ image, qr }); onBusy?.(true);
      return;
    }
    const problem = result.ok ? onRead(result.payment) : result.message;
    if (problem) { setError(problem); setAttempt((n) => n + 1); return; }
    setError(undefined);
    setMode("menu");
  }
  async function fromImage() {
    if (picking || disabled || photo) return;
    setPicking(true); onBusy?.(true);
    setError(undefined);
    try {
      const result = await readQrFromImage(true);
      if (result && mounted.current) read(result.data, result.image, result.qr);
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "Không đọc được ảnh QR.");
    } finally { if (mounted.current) { setPicking(false); onBusy?.(!!pending.current); } }
  }
  return (
    <View className="gap-3 rounded-card border border-border bg-surface p-4">
      <View className="flex-row items-center gap-2">
        <QrCode size={18} color={colors.primary} />
        <Text accessibilityRole="header" className="font-sans-bold text-[15px] text-ink">Điền nhanh từ mã QR</Text>
      </View>
      {error && <Callout icon={CircleAlert} tone="danger" live>{error}</Callout>}
      {photo ? (
        <>
          <Text accessibilityLiveRegion="polite" className="font-sans text-[13px] text-muted-foreground">Đang đọc tên chủ tài khoản trên ảnh…</Text>
          <QrPhotoReader key={photo.qr ? "qr" : "whole"} image={photo.image} qr={photo.qr} onText={finishPhoto} />
          <Button label="Nhập tên thủ công" size="sm" variant="ghost" onPress={() => finishPhoto("", false)} />
        </>
      ) : mode === "menu" ? (
        <View className="flex-row gap-2.5">
          <Tile icon={Camera} title="Quét camera" hint="Quét mã QR nhận tiền đang mở trên máy khác" disabled={disabled || picking} onPress={() => { setError(undefined); setMode("camera"); }} />
          <Tile icon={ImageUp} title="Chọn ảnh QR" hint="Chọn ảnh chụp mã QR có cả tên chủ tài khoản" busy={picking} disabled={disabled} onPress={() => void fromImage()} />
        </View>
      ) : (
        <>
          <PaymentQrCamera key={attempt} onScan={read} readPrintedName />
          <Button label="Đóng camera" size="sm" variant="ghost" onPress={() => setMode("menu")} />
        </>
      )}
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
