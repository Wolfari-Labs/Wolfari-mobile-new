import { useFocusEffect } from "expo-router";
import { Hourglass } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Text, View } from "react-native";

import { CircleAlert, CircleCheck, CircleX } from "@/shared/ui/brand-lucide";
import { openPaymentApp } from "@/features/payments/open-payment-app";
import { paymentSandboxEnabled } from "@/features/payments/sandbox-config";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { ResourceState } from "@/shared/ui/resource-state";
import { Sheet } from "@/shared/ui/sheet";
import { sandboxPaymentUrl } from "../extended-model";
import { money } from "../model";
import { payosCheckoutUrl, payosStatusLabel } from "../payos";
import type { Contribution, PaymentAttempt } from "../types";
import { StatusHead, Step, WaitSpinner } from "./sheet-parts";

const note = (text: string) => <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">{text}</Text>;

/** Reads the attempt again whenever the app comes back (from the bank or the payment page) and while it waits. */
function useAttemptRefresh(reload: () => Promise<unknown>, waiting: boolean, everyMs: number) {
  useFocusEffect(useCallback(() => {
    const refresh = () => { if (AppState.currentState === "active") void reload(); };
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") refresh(); });
    const timer = waiting ? setInterval(refresh, everyMs) : undefined;
    return () => { listener.remove(); if (timer) clearInterval(timer); };
  }, [reload, waiting, everyMs]));
}

/**
 * Real-money checkout. The app only opens payOS's page and reads the attempt back; the server
 * confirms the contribution when payOS's signed webhook (or reconciliation) proves the transfer.
 */
export function PayosPaymentSheet({ attempt, onClose, onUpdate, onRetry }: { attempt: PaymentAttempt; onClose(): void; onUpdate(): Promise<unknown>; onRetry?: () => void }) {
  const api = useApi();
  const [openError, setOpenError] = useState<string>();
  const opened = useRef(false), notified = useRef(false);
  const resource = useResource(useCallback(async (signal: AbortSignal) => {
    const row = await api.finance.attempt(attempt.id, signal);
    if (row.id !== attempt.id || row.contribution_id !== attempt.contribution_id || row.amount !== attempt.amount
      || row.currency !== "VND" || row.provider !== "PAYOS" || row.environment !== "LIVE")
      throw Error("Thông tin thanh toán không khớp khoản góp.");
    if (row.payment_url) payosCheckoutUrl(row.payment_url);
    return row;
  }, [api, attempt.id, attempt.contribution_id, attempt.amount]));
  const row = resource.data, reload = resource.reload;
  const waiting = !!row && (["CREATED", "PENDING"].includes(row.status) || (row.needs_reconciliation && row.status !== "SUCCEEDED"));
  useAttemptRefresh(reload, waiting, 3000);
  const open = useCallback((url: string) => {
    setOpenError(undefined);
    void openPaymentApp(payosCheckoutUrl(url)).catch(() => setOpenError("Không mở được trang thanh toán payOS. Thử lại."));
  }, []);
  useEffect(() => {
    // Open payOS once as soon as its link exists, like a checkout in any shopping app.
    if (!opened.current && row?.status === "PENDING" && row.payment_url && !row.needs_reconciliation) {
      opened.current = true;
      open(row.payment_url);
    }
  }, [row?.status, row?.payment_url, row?.needs_reconciliation, open]);
  useEffect(() => {
    if (row?.status === "SUCCEEDED" && !notified.current) { notified.current = true; void onUpdate(); }
  }, [row?.status, onUpdate]);
  const succeeded = row?.status === "SUCCEEDED";
  const failed = !!row && !row.needs_reconciliation && ["FAILED", "EXPIRED"].includes(row.status);
  const step2: "done" | "current" | "todo" = !row || row.status === "CREATED" ? "todo" : succeeded || row.needs_reconciliation ? "done" : "current";
  const step3: "done" | "current" | "todo" = succeeded ? "done" : row?.needs_reconciliation ? "current" : "todo";
  return (
    <Sheet
      open
      title="Thanh toán qua payOS"
      description={`${money(attempt.amount)} · khoản góp quỹ nhóm`}
      onClose={onClose}
      footer={row ? (
        <>
          {row.status === "PENDING" && row.payment_url && !row.needs_reconciliation && <Button label="Mở trang thanh toán payOS" onPress={() => open(row.payment_url!)} />}
          {onRetry && failed && <Button label="Tạo link thanh toán mới" onPress={onRetry} />}
          {!succeeded && <Button label="Kiểm tra kết quả" size="md" variant="outline" disabled={resource.loading} onPress={() => void reload()} />}
          {succeeded && <Button label="Xong" onPress={onClose} />}
        </>
      ) : undefined}
    >
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!row} onRetry={() => void reload()} />
      {row && (
        <>
          {succeeded ? (
            <StatusHead icon={CircleCheck} tone="success" title={`Đã góp ${money(attempt.amount)}`} message="Khoản góp đã được xác nhận tự động. Người giữ quỹ cũng nhận được thông báo." />
          ) : failed ? (
            <StatusHead icon={CircleX} tone="danger" title={payosStatusLabel(row.status, row.needs_reconciliation)} message="Bạn chưa bị trừ tiền qua lệnh này. Tạo link mới để thử lại." />
          ) : (
            <View className="flex-row items-center gap-4 rounded-card border border-border bg-surface p-4">
              <WaitSpinner icon={Hourglass} />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text accessibilityLiveRegion="polite" className="font-sans-bold text-[15px] text-ink">{payosStatusLabel(row.status, row.needs_reconciliation)}</Text>
                {note(row.status === "CREATED" ? "Đang tạo link thanh toán, vui lòng chờ vài giây." : "Trạng thái tự cập nhật khi ngân hàng báo tiền đã về.")}
              </View>
            </View>
          )}
          <View>
            <Step state={row.status === "CREATED" ? "current" : "done"} title="Tạo lệnh thanh toán" />
            <Step state={step2} title="Chuyển khoản qua payOS" detail={step2 === "current" ? "Giữ nguyên số tiền và nội dung" : undefined} />
            <Step last state={step3} title="Quỹ nhận tiền" detail={step3 === "current" ? "Đang đối chiếu với payOS" : "Khoản góp chuyển sang Đã góp"} />
          </View>
          {row.needs_reconciliation && !succeeded && (
            <Callout tone="info">Wolfari đang hỏi payOS kết quả. Nếu đã chuyển tiền, đừng chuyển lại: khoản góp sẽ tự cập nhật hoặc người giữ quỹ đối soát.</Callout>
          )}
          {openError && <Callout icon={CircleAlert} tone="danger">{openError}</Callout>}
        </>
      )}
      {!succeeded && (
        <>
          {note("Tiền thật: chuyển khoản qua VietQR vào đúng tài khoản nhận của quỹ.")}
          {/* Seen with ACB: payOS's page shows its own virtual account (e.g. LOCC…), which forwards to the Holder's. */}
          {note("Trang payOS có thể hiện số tài khoản ảo của payOS, khác số tài khoản của quỹ: tiền vẫn về tài khoản người giữ quỹ. Giữ nguyên số tiền và nội dung; không chuyển từ chính tài khoản nhận.")}
          {note("Thanh toán xong, quay lại Wolfari. Trạng thái tự cập nhật khi ngân hàng báo tiền đã về.")}
        </>
      )}
    </Sheet>
  );
}

const momoLabels: Record<string, string> = {
  CREATED: "Đang tạo thanh toán…", PENDING: "Chờ thanh toán", SUCCEEDED: "Thanh toán thử thành công",
  FAILED: "Thanh toán không thành công", EXPIRED: "Thanh toán đã hết hạn", CANCELLED: "Đã hủy thanh toán",
};

/** MoMo test environment: no real money moves. */
export function MomoPaymentSheet({ attempt, onClose, onUpdate, onRetry }: { attempt: PaymentAttempt; onClose(): void; onUpdate(): Promise<unknown>; onRetry?: () => void }) {
  const api = useApi();
  const [openError, setOpenError] = useState<string>();
  const notified = useRef(false);
  const resource = useResource(useCallback(async (signal: AbortSignal) => {
    const row = await api.finance.attempt(attempt.id, signal);
    if (row.id !== attempt.id || row.contribution_id !== attempt.contribution_id || row.amount !== attempt.amount || row.currency !== "VND" || row.provider !== "MOMO_SANDBOX" || row.environment !== "SANDBOX")
      throw Error("Thông tin thanh toán không khớp khoản góp.");
    if (row.payment_url) sandboxPaymentUrl(row.payment_url);
    return row;
  }, [api, attempt.id, attempt.contribution_id, attempt.amount]));
  const row = resource.data, reload = resource.reload;
  useAttemptRefresh(reload, !!row && ["CREATED", "PENDING"].includes(row.status), 4000);
  useEffect(() => {
    if (row?.status === "SUCCEEDED" && !notified.current) { notified.current = true; void onUpdate(); }
  }, [row?.status, onUpdate]);
  return (
    <Sheet open title="Góp quỹ qua MoMo Test" description={`${money(attempt.amount)} · môi trường thử, không chuyển tiền thật`} onClose={onClose}>
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!row} onRetry={() => void reload()} />
      {row && (
        <>
          <Text className="font-sans-bold text-[17px] text-ink">{momoLabels[row.status] ?? "Đang đối chiếu thanh toán"}</Text>
          {row.needs_reconciliation && note("Kết quả cần người giữ quỹ đối soát tại công cụ quỹ.")}
          {paymentSandboxEnabled && row.payment_url && row.status === "PENDING" && !row.needs_reconciliation && (
            <Button
              label="Mở MoMo Test"
              onPress={() => {
                setOpenError(undefined);
                void openPaymentApp(sandboxPaymentUrl(row.payment_url!)).catch(() => setOpenError("Không mở được thanh toán. Kiểm tra đã cài MoMo Test rồi thử lại."));
              }}
            />
          )}
          {openError && <Callout icon={CircleAlert} tone="danger">{openError}</Callout>}
          {row.status !== "SUCCEEDED" && <Button label="Kiểm tra kết quả thanh toán" size="md" variant="outline" disabled={resource.loading} onPress={() => void reload()} />}
          {paymentSandboxEnabled && onRetry && !row.needs_reconciliation && ["FAILED", "EXPIRED", "CANCELLED"].includes(row.status) && (
            <Button label="Tạo lần thanh toán mới" size="md" variant="secondary" onPress={onRetry} />
          )}
        </>
      )}
      {paymentSandboxEnabled && note("Sau khi thanh toán, quay lại đây. App cập nhật khoản góp theo kết quả xác minh từ máy chủ.")}
    </Sheet>
  );
}

/** Attempt states during which the server rejects every manual contribution action. */
const inFlight = (status: string | undefined) => status === "CREATED" || status === "PENDING";

/**
 * A pending contribution with a known latest online payment loads that attempt once; while the
 * provider has not answered, manual actions are replaced by a way back into the payment.
 */
export function AttemptGate({ item, children, onOpen, locked }: { item: Contribution; children: ReactNode; onOpen(item: Contribution): void; locked: boolean }) {
  const watch = item.status === "PENDING" && !!item.latest_payment_attempt_id;
  return watch ? <WatchedAttempt item={item} onOpen={onOpen} locked={locked}>{children}</WatchedAttempt> : <>{children}</>;
}

function WatchedAttempt({ item, children, onOpen, locked }: { item: Contribution; children: ReactNode; onOpen(item: Contribution): void; locked: boolean }) {
  const api = useApi();
  const attemptId = item.latest_payment_attempt_id!;
  const attempt = useResource(useCallback((signal: AbortSignal) => api.finance.attempt(attemptId, signal), [api, attemptId]));
  if (attempt.loading && !attempt.data) return note("Đang kiểm tra thanh toán…");
  const row = attempt.data;
  // The server keeps an attempt that awaits reconciliation in flight as well.
  if (!inFlight(row?.status) && !(row?.needs_reconciliation && row.status !== "SUCCEEDED")) return <>{children}</>;
  const provider = row?.provider === "PAYOS" ? "payOS" : "MoMo";
  return (
    <View className="gap-2">
      <Text className="font-sans-medium text-[13px] leading-[19px] text-warning">
        Đang chờ kết quả {provider}. Các thao tác khác tạm khóa cho đến khi {provider} trả kết quả.
      </Text>
      <Button label={`Xem thanh toán ${provider}`} size="sm" variant="secondary" disabled={locked} onPress={() => onOpen(item)} />
    </View>
  );
}
