import { Landmark } from "lucide-react-native";
import { useCallback } from "react";
import { Text, View } from "react-native";

import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { Badge, type Tone } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { EmptyState } from "@/shared/ui/empty-state";
import { ResourceState } from "@/shared/ui/resource-state";
import type { FinanceFormSpec } from "../form-spec";
import { bankTransferResolutionLabels, bankTransferResolveForm } from "../forms";
import { historyTimeLabel } from "../history-labels";
import { money } from "../model";
import type { BankTransfer, Fund } from "../types";

const statusLabel: Record<BankTransfer["processing_status"], [string, Tone]> = {
  MATCHED: ["Đã ghi vào quỹ", "success"],
  NEEDS_REVIEW: ["Cần xem lại", "danger"],
  UNMATCHED: ["Chưa khớp", "warning"],
  IGNORED: ["Bỏ qua", "neutral"],
  RESOLVED: ["Đã xử lý", "success"],
};
const reviewText: Record<string, string> = {
  NO_REFERENCE: "Nội dung chuyển khoản không có mã tham chiếu của khoản góp.",
  UNKNOWN_REFERENCE: "Mã tham chiếu không khớp khoản góp nào của quỹ.",
  MULTIPLE_REFERENCES: "Nội dung có nhiều mã tham chiếu nên không tự ghi.",
  ACCOUNT_MISMATCH: "Thông tin ngân hàng hoặc số tài khoản nhận cần được đối chiếu.",
  AMOUNT_MISMATCH: "Số tiền chuyển khác số tiền phải góp.",
  CONTRIBUTION_NOT_PAYABLE: "Khoản góp không còn ở trạng thái chờ góp (đã hủy, miễn hoặc đổi).",
  ALREADY_CONFIRMED: "Khoản góp này đã được xác nhận trước đó; có thể là chuyển trùng.",
  FUND_NOT_OPEN: "Quỹ không còn mở khi tiền về.",
  VERSION_LIMIT: "Quỹ đã đạt giới hạn phiên bản; liên hệ người quản trị.",
  OUTGOING: "Giao dịch tiền ra, không phải tiền góp.",
};

/** Owner/Holder view of money that reached the fund's bank account through SePay. */
export function BankTransfers({ fund, timezone, holder, writable, locked, open, who }: {
  fund: Fund;
  timezone: string;
  holder: boolean;
  writable: boolean;
  locked: boolean;
  open(spec: FinanceFormSpec): void;
  who(userId: string): string;
}) {
  const api = useApi();
  const { id, finance_version } = fund;
  const rows = useResource(useCallback((signal: AbortSignal) => {
    // Resolving a transfer advances the fund version while this panel stays mounted.
    void finance_version;
    return api.finance.bankTransfers(id, signal);
  }, [api, id, finance_version]));
  const review = rows.data?.filter((row) => row.processing_status === "NEEDS_REVIEW").length ?? 0;
  return (
    <View className="gap-3">
      <Callout tone="info">SePay tự xác nhận khoản góp khi khớp ngân hàng, số tài khoản nhận, mã khoản góp và số tiền. Người giữ quỹ xem lại các giao dịch cần đối chiếu tại đây.</Callout>
      {review > 0 && (
        <Callout tone="warning">
          {review} giao dịch cần xem lại. Quỹ chỉ chốt được khi đã xử lý hết: hoàn lại tiền hoặc xác nhận tay khoản góp tương ứng ở tab Đóng góp, rồi bấm “Đã xử lý” trên từng giao dịch.
        </Callout>
      )}
      <ResourceState loading={rows.loading} error={rows.error} hasData={!!rows.data} onRetry={() => void rows.reload()} />
      {rows.data && !rows.data.length && <EmptyState icon={Landmark} title="Chưa có tiền về" body="Khi thành viên chuyển khoản với đúng nội dung, giao dịch sẽ hiện ở đây." />}
      {rows.data?.map((row) => {
        const [label, tone] = statusLabel[row.processing_status];
        return (
          <View key={row.id} className="gap-1.5 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="font-sans-extrabold text-[17px] text-ink">{row.transfer_type === "OUT" ? "−" : "+"}{money(row.amount)}</Text>
              <Badge label={label} tone={tone} />
            </View>
            <Text selectable className="font-sans text-[14px] leading-[20px] text-foreground">{row.content || "Không có nội dung"}</Text>
            <Text className="font-sans text-[12px] text-muted-foreground">
              {row.bank_gateway ? `${row.bank_gateway} · ` : ""}TK {row.account_number_masked} · {historyTimeLabel(row.transaction_at ?? row.received_at, timezone)}
            </Text>
            {row.review_reason && <Text className="font-sans text-[13px] text-warning">{reviewText[row.review_reason] ?? row.review_reason}</Text>}
            {row.processing_status === "MATCHED" && <Text className="font-sans text-[12px] text-muted-foreground">Đã tự xác nhận khoản góp tương ứng.</Text>}
            {row.processing_status === "RESOLVED" && row.resolution && (
              <>
                <Text className="font-sans-medium text-[14px] text-foreground">{bankTransferResolutionLabels[row.resolution]}</Text>
                {row.resolution_note && <Text selectable className="font-sans text-[12px] text-muted-foreground">Ghi chú: {row.resolution_note}</Text>}
                <Text className="font-sans text-[12px] text-muted-foreground">
                  {row.resolved_by_user_id ? who(row.resolved_by_user_id) : "Người giữ quỹ"}
                  {row.resolved_at ? ` · ${historyTimeLabel(row.resolved_at, timezone)}` : ""}
                </Text>
              </>
            )}
            {row.processing_status === "NEEDS_REVIEW" && holder && writable && (
              <Button
                label="Đã xử lý"
                size="sm"
                variant="secondary"
                className="mt-1"
                accessibilityLabel={`Đã xử lý · ${money(row.amount)} · ${row.content || "không có nội dung"}`}
                disabled={locked}
                onPress={() => open(bankTransferResolveForm(fund, row))}
              />
            )}
            {row.processing_status === "NEEDS_REVIEW" && !holder && <Text className="font-sans text-[12px] text-muted-foreground">Người giữ quỹ sẽ xử lý giao dịch này.</Text>}
          </View>
        );
      })}
    </View>
  );
}
