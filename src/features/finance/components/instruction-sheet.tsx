import * as Clipboard from "expo-clipboard";
import { openURL } from "expo-linking";
import { Copy, Landmark } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Platform, Text, useWindowDimensions, View } from "react-native";

import { CircleAlert, QrCode } from "@/shared/ui/brand-lucide";
import { bankReturnUrl } from "@/features/payments/model/bank-return";
import { InviteQr } from "@/features/trips/components/invite-qr";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { Disclosure } from "@/shared/ui/disclosure";
import { ResourceState } from "@/shared/ui/resource-state";
import { Sheet } from "@/shared/ui/sheet";
import { Press } from "@/shared/ui/press";
import { bankDisplayName } from "../bank-names";
import { AUTOFILL_BANK_APPS, bankAppDeeplink, instructionQrPayload } from "../extended-model";
import { money } from "../model";
import type { PaymentInstruction } from "../types";
import { useFollow, type Follow } from "../use-fund-sync";
import { InfoCard } from "./sheet-parts";

// The app scheme from app.json. Not createURL(): in Expo Go that is exp://<LAN IP>:<port>,
// which would be sent to dl.vietqr.io and the bank app.
const RETURN_URL = bankReturnUrl();

function deeplinkFor(row: PaymentInstruction, appId: string): string | undefined {
  // Bank apps exist only on phones; on web, window.open would also send the app's origin as Referer.
  if (Platform.OS === "web") return undefined;
  try { return bankAppDeeplink(row, appId, RETURN_URL); } catch { return undefined; }
}

/** How to pay one contribution: the VietQR, the transfer details to copy, and bank app shortcuts. */
export function InstructionSheet({ contributionId, stopped, follow, onClose, onPayos }: {
  contributionId: string;
  /** Set once this QR must not be paid any more, even while the sheet is open. */
  stopped?: string;
  follow: Follow;
  onClose(): void;
  onPayos?: () => void;
}) {
  const { colors } = useTheme();
  const api = useApi();
  const { width } = useWindowDimensions();
  const [consent, setConsent] = useState(false);
  const [openError, setOpenError] = useState<string>();
  const [copied, setCopied] = useState<string>();
  const resource = useResource(useCallback(async (signal: AbortSignal) => {
    const instruction = await api.finance.instruction(contributionId, signal);
    if (instruction.contribution_id !== contributionId) throw new Error("Chỉ dẫn thanh toán không hợp lệ.");
    // Drawn here from the payload, and only if it encodes exactly this instruction.
    return { ...instruction, qr_payload: instructionQrPayload(instruction) };
  }, [api, contributionId]), !stopped);
  useFollow(follow, resource.refresh);
  const row = stopped ? undefined : resource.data;
  const copy = async (value: string, done: string) => {
    try { await Clipboard.setStringAsync(value); setCopied(done); }
    catch { setCopied("Không sao chép được. Hãy chọn và sao chép thủ công."); }
  };
  const apps = row ? AUTOFILL_BANK_APPS.filter((app) => deeplinkFor(row, app.id)) : [];
  const payos = !!(row && onPayos && row.online_payment_providers.includes("PAYOS"));
  const copyButton = (label: string, value: string, done: string) => (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => void copy(value, done)}
      face="h-10 w-10 items-center justify-center rounded-full bg-primary-soft"
    >
      <Copy size={17} color={colors.primary} />
    </Press>
  );
  return (
    <Sheet
      open
      title="Góp quỹ bằng VietQR"
      description={row ? `Chuyển ${money(row.amount)} vào quỹ nhóm` : undefined}
      onClose={onClose}
      footer={payos ? <Button label="Thanh toán qua payOS" accessibilityLabel={`Thanh toán ${money(row!.amount)} qua payOS`} onPress={onPayos!} /> : undefined}
    >
      {stopped ? <Callout icon={CircleAlert} tone="warning" live>{stopped}</Callout> : <ResourceState loading={resource.loading} error={resource.error} hasData={!!row} onRetry={() => void resource.reload()} />}
      {row && (
        <>
          {payos && (
            <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
              payOS tự xác nhận khi tiền về tài khoản của người giữ quỹ. Hoặc quét mã bên dưới rồi báo đã chuyển.
            </Text>
          )}
          <View className="items-center gap-2.5 rounded-card border border-border bg-surface p-4">
            <Text selectable className="font-sans-extrabold text-[30px] leading-[36px] tracking-[-0.5px] text-ink" style={{ fontVariant: ["tabular-nums"] }}>
              {money(row.amount)}
            </Text>
            <View className="self-stretch rounded-[18px] border-2 border-border p-2">
              <InviteQr value={row.qr_payload} size={Math.min(280, width - 116)} label="Mã VietQR" />
            </View>
            <View className="flex-row items-center gap-1.5">
              <QrCode size={14} color={colors.mutedForeground} />
              <Text className="font-sans text-[13px] text-muted-foreground">Mở app ngân hàng, chọn Quét QR</Text>
            </View>
          </View>
          <InfoCard
            rows={[
              { label: "Ngân hàng", value: bankDisplayName(row.bank_bin) },
              { label: "Tài khoản", value: row.account_number, action: copyButton("Sao chép số tài khoản", row.account_number, "Đã sao chép số tài khoản.") },
              { label: "Chủ tài khoản", value: row.recipient_name },
              { label: "Nội dung", value: row.reference, stacked: true, action: copyButton("Sao chép nội dung chuyển khoản", row.reference, "Đã sao chép nội dung chuyển khoản.") },
            ]}
          />
          <Button label="Sao chép mã QR" icon={Copy} size="md" variant="outline" onPress={() => void copy(row.qr_payload, "Đã sao chép mã QR. Dán vào tính năng quét từ ảnh/mã của app ngân hàng.")} />
          {copied && <Text accessibilityRole="alert" className="text-center font-sans-semibold text-[13px] text-success">{copied}</Text>}
          {apps.length > 0 &&
            (consent ? (
              <View className="gap-2">
                <Text accessibilityRole="header" className="font-sans-bold text-[15px] text-ink">Mở app ngân hàng</Text>
                <Text className="font-sans text-[13px] text-muted-foreground">Kiểm tra và xác nhận giao dịch trong ứng dụng ngân hàng.</Text>
                {apps.map((app) => {
                  const url = deeplinkFor(row, app.id);
                  return url ? (
                    <Button
                      key={app.id}
                      label={app.name}
                      icon={Landmark}
                      size="md"
                      variant="outline"
                      accessibilityLabel={`Mở ${app.name} để chuyển ${money(row.amount)}`}
                      onPress={() => {
                        setOpenError(undefined);
                        void openURL(url).catch(() => setOpenError(`Không mở được liên kết ${app.name}. Sao chép thông tin ở trên để chuyển thủ công.`));
                      }}
                    />
                  ) : null;
                })}
                {openError && <Callout icon={CircleAlert} tone="danger">{openError}</Callout>}
              </View>
            ) : (
              <View className="gap-2">
                <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
                  Tài khoản, số tiền và nội dung sẽ qua VietQR.io để mở ngân hàng với thông tin điền sẵn.
                </Text>
                <Button label="Mở app ngân hàng qua VietQR.io" icon={Landmark} size="md" variant="secondary" onPress={() => setConsent(true)} />
              </View>
            ))}
          <Text className="font-sans text-[13px] text-muted-foreground">Chuyển xong, trở lại khoản góp để báo đã chuyển.</Text>
          <Disclosure title="Lưu ý chuyển khoản" points={["Đối chiếu tên người nhận trong ngân hàng trước khi xác nhận.", "Mở hoặc quét mã chưa làm thay đổi số dư quỹ."]} />
        </>
      )}
    </Sheet>
  );
}
