import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { Check, Power } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { CircleAlert, Pencil, QrCode } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { Disclosure } from "@/shared/ui/disclosure";
import { toast } from "@/shared/ui/toast";
import { Press } from "@/shared/ui/press";
import { groupAccount } from "../account-format";
import { bankDisplayName } from "../bank-names";
import type { Destination } from "../types";
import { resolveVietQrBank } from "../vietqr-banks";
import { QrImage } from "./qr-image";

/** Receiving QR (no amount/reference) for a VietQR destination whose details the viewer can already see. */
export function destinationQrUrl(row: Destination): string | undefined {
  const bin = row.bank_code ? resolveVietQrBank(row.bank_code)?.bin : undefined;
  if (!bin || !row.account_number || !/^[\dA-Za-z]{1,19}$/.test(row.account_number)) return undefined;
  const url = new URL(`https://img.vietqr.io/image/${bin}-${row.account_number}-compact2.svg`);
  if (row.account_name) url.searchParams.set("accountName", row.account_name);
  return url.href;
}

/** One receiving account, drawn like the bank card people will match it against. */
export function DestinationCard({ row, canConfirm, canManage, disabled, onConfirm, onEdit, onToggle }: {
  row: Destination;
  /** The Holder may confirm; the Owner may edit and switch it off. */
  canConfirm: boolean;
  canManage: boolean;
  disabled: boolean;
  onConfirm(): void;
  onEdit(): void;
  onToggle(): void;
}) {
  const { colors } = useTheme();
  const [qrOpen, setQrOpen] = useState(false), [consent, setConsent] = useState(false), [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const vietqr = row.destination_type === "VIETQR";
  const [bank, bankNote] = vietqr ? bankDisplayName(row.bank_code ?? "").split(" · ") : ["MoMo", "Ví thử nghiệm (sandbox)"];
  const number = row.account_number ?? row.momo_phone;
  const qrUrl = vietqr && row.active ? destinationQrUrl(row) : undefined;
  const status = !row.active
    ? { tone: colors.mutedForeground, text: "Đã tắt · không nhận khoản góp mới" }
    : row.confirmed_by_holder_at
      ? { tone: colors.success, text: "Người giữ quỹ đã xác nhận" }
      : { tone: colors.warning, text: "Chờ người giữ quỹ xác nhận" };
  const gradient = !row.active ? (["#8b949c", "#5d666e"] as const) : vietqr ? (["#14806b", "#0f3a45"] as const) : (["#c2338a", "#8e1f63"] as const);
  const accountLabel = `${vietqr ? bankDisplayName(row.bank_code ?? "") : "MoMo"} ${number ?? ""}`;
  return (
    <View className="overflow-hidden rounded-card border border-border bg-surface" style={!row.active ? { opacity: 0.85 } : undefined}>
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18, gap: 12, minHeight: 150 }}>
        <View className="flex-row items-start gap-2.5">
          <View className="flex-1">
            <Text numberOfLines={1} className="font-sans-bold text-[18px] text-white">{bank}</Text>
            {!!bankNote && <Text numberOfLines={1} className="font-sans-semibold text-[12px] text-white/80">{bankNote}</Text>}
          </View>
          <View className="flex-row gap-1.5">
            {row.is_default && <Text className="overflow-hidden rounded-full bg-white/20 px-2.5 py-0.5 font-sans-bold text-[11px] text-white">Mặc định</Text>}
            <Text className="overflow-hidden rounded-full bg-white/20 px-2.5 py-0.5 font-sans-bold text-[11px] text-white">{vietqr ? "VietQR" : "SANDBOX"}</Text>
          </View>
        </View>
        {number ? (
          <View className="flex-row items-center gap-2.5">
            <Text selectable accessibilityLabel={`Số tài khoản ${number}`} className="flex-1 font-sans-bold text-[22px] tracking-[1.5px] text-white" style={{ fontVariant: ["tabular-nums"] }}>
              {groupAccount(number)}
            </Text>
            <Press
              accessibilityRole="button"
              accessibilityLabel={`Sao chép số tài khoản ${number}`}
              hitSlop={8}
              onPress={() => void Clipboard.setStringAsync(number).then(() => {
                setCopied(true);
                toast.pill("Đã sao chép số tài khoản");
              })}
              face="rounded-full bg-white/20 px-3 py-1.5"
            >
              <Text className="font-sans-bold text-[12px] text-white">{copied ? "Đã chép ✓" : "Sao chép"}</Text>
            </Press>
          </View>
        ) : (
          <Text className="font-sans text-[13px] text-white/85">Số tài khoản có trong mã QR của khoản góp của bạn.</Text>
        )}
        {!!row.account_name && <Text selectable numberOfLines={1} className="font-sans-bold text-[14px] tracking-[1px] text-white/90">{row.account_name.toUpperCase()}</Text>}
      </LinearGradient>
      <View className="gap-3 p-4">
        <View className="flex-row items-center gap-2">
          <View style={{ backgroundColor: status.tone }} className="h-2 w-2 rounded-full" />
          <Text style={{ color: status.tone }} className="font-sans-semibold text-[13px]">{status.text}</Text>
        </View>
        {canConfirm && (
          <Button
            label="Xác nhận tài khoản nhận"
            icon={Check}
            size="md"
            accessibilityLabel={`Xác nhận tài khoản ${accountLabel}${row.account_name ? ` ${row.account_name}` : ""}`.trim()}
            disabled={disabled}
            onPress={onConfirm}
          />
        )}
        {qrUrl &&
          (qrOpen ? (
            <View className="gap-2.5">
              {consent ? (
                <QrImage url={qrUrl} label={`Mã QR nhận tiền ${accountLabel}`} onError={() => setFailed(true)} />
              ) : (
                <>
                  <Callout tone="info">Để tải ảnh QR nhận tiền, ngân hàng, số tài khoản và tên người nhận sẽ được gửi đến Casso (img.vietqr.io). Chỉ tiếp tục nếu bạn đồng ý.</Callout>
                  <Button label="Đồng ý tải ảnh QR" size="sm" variant="secondary" onPress={() => setConsent(true)} />
                </>
              )}
              {failed && <Callout icon={CircleAlert} tone="warning">Không tải được ảnh QR. Kiểm tra mạng; thông tin tài khoản vẫn hiển thị ở trên.</Callout>}
              {consent && <Disclosure title="Mã này dùng khi nào?" points={["Mã không kèm số tiền hay nội dung; người chuyển tự nhập.", "Để khớp đúng khoản góp, mở tab Đóng góp và dùng QR của khoản đóng của bạn."]} />}
              <Button label="Ẩn mã QR" size="sm" variant="ghost" onPress={() => setQrOpen(false)} />
            </View>
          ) : (
            <Button
              label="Xem mã QR nhận tiền"
              icon={QrCode}
              size="sm"
              variant="outline"
              accessibilityLabel={`Xem mã QR nhận tiền ${accountLabel}`}
              onPress={() => { setQrOpen(true); setConsent(false); setFailed(false); }}
            />
          ))}
        {canManage && (
          <View className="flex-row justify-end gap-1.5 border-t border-border pt-2.5">
            {vietqr && <Button label="Sửa" icon={Pencil} size="sm" variant="ghost" disabled={disabled} accessibilityLabel="Sửa tài khoản nhận" onPress={onEdit} />}
            <Button
              label={row.active ? "Tắt tài khoản" : "Bật lại"}
              icon={Power}
              size="sm"
              variant={row.active ? "dangerSoft" : "secondary"}
              disabled={disabled}
              accessibilityLabel={row.active ? "Tắt tài khoản nhận" : "Bật lại tài khoản nhận"}
              onPress={onToggle}
            />
          </View>
        )}
      </View>
    </View>
  );
}
