import { useCallback, useState } from "react";
import { Text, View } from "react-native";

import { CircleCheck } from "@/shared/ui/brand-lucide";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { Disclosure } from "@/shared/ui/disclosure";
import { ResourceState } from "@/shared/ui/resource-state";
import { Sheet } from "@/shared/ui/sheet";
import { closureChecklist, type ChecklistTarget } from "../closure-readiness";
import { money, statusLabels } from "../model";
import type { Closure, Fund } from "../types";
import { useFollow, type Follow } from "../use-fund-sync";
import { InfoCard } from "./sheet-parts";

/** One closure snapshot: who has confirmed, and the confirm / remind / cancel actions. */
export function ClosureSheet({ closureId, owner, userId, who, writable, busy, blockedReason, follow, onClose, onAction }: {
  closureId: string;
  owner: boolean;
  userId: string;
  who(userId: string): string;
  writable: boolean;
  busy: boolean;
  blockedReason?: string;
  follow: Follow;
  onClose(): void;
  onAction(row: Closure, action: "confirm" | "cancel" | "remind"): void;
}) {
  const api = useApi();
  const resource = useResource(useCallback((signal: AbortSignal) => api.finance.closure(closureId, signal), [api, closureId]));
  useFollow(follow, resource.refresh);
  const [expanded, setExpanded] = useState(false);
  const row = resource.data;
  const disabled = busy || !!blockedReason || resource.loading || !!resource.error;
  const mine = row?.status === "PENDING_CONFIRMATIONS" && writable && row.confirmations.some((item) => item.user_id === userId && !item.confirmed_at);
  return (
    <Sheet
      open
      title="Bản chốt quỹ"
      description={row ? statusLabels[row.status] : undefined}
      onClose={() => { if (!busy) onClose(); }}
      footer={mine ? <Button label="Xác nhận bản chốt này" loading={busy} disabled={disabled} onPress={() => onAction(row!, "confirm")} /> : undefined}
    >
      <ResourceState loading={resource.loading} error={resource.error} hasData={!!row} onRetry={() => void resource.reload()} />
      {row && (
        <>
          <InfoCard
            rows={[
              { label: "Số dư bản chốt", value: money(row.snapshot.fund.current_balance) },
              ...row.confirmations.map((item) => ({ label: who(item.user_id), value: item.confirmed_at ? "Đã xác nhận" : "Chưa xác nhận" })),
            ]}
          />
          {row.status === "PENDING_CONFIRMATIONS" && writable && (
            <>
              {blockedReason && <Callout tone="warning">{blockedReason}</Callout>}
              {mine && (
                <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
                  Bạn xác nhận số liệu trong bản chốt này. Khi đủ mọi người xác nhận, quỹ đóng và chỉ còn xem lịch sử.
                </Text>
              )}
              {owner && (
                <Disclosure title="Tùy chọn chốt quỹ">
                  <View className="gap-2">
                    <Button label="Nhắc thành viên xác nhận" size="md" variant="outline" disabled={disabled} onPress={() => onAction(row, "remind")} />
                    <Button label="Hủy phiên chốt quỹ" size="md" variant="dangerSoft" disabled={disabled} onPress={() => onAction(row, "cancel")} />
                  </View>
                </Disclosure>
              )}
            </>
          )}
          <Text className="font-sans text-[13px] text-muted-foreground">Bản chốt giữ nguyên số liệu tại lúc yêu cầu chốt quỹ.</Text>
          <Button label={expanded ? "Thu gọn bản chốt" : "Xem toàn bộ bản chốt"} size="md" variant="outline" onPress={() => setExpanded(!expanded)} />
          {expanded && (
            <View className="gap-4">
              {([
                ["contribution_requests", "Yêu cầu đóng góp"], ["contributions", "Đóng góp"], ["expenses", "Khoản chi"],
                ["financial_notes", "Khoản ngoài quỹ"], ["refunds", "Hoàn tiền"], ["ledger", "Sổ giao dịch"],
              ] as const).map(([key, label]) => <SnapshotSection key={key} label={label} rows={row.snapshot[key]} who={who} />)}
            </View>
          )}
        </>
      )}
    </Sheet>
  );
}

const txLabels: Record<string, string> = { CONTRIBUTION: "Đóng góp", EXPENSE: "Khoản chi", REFUND: "Hoàn tiền", REVERSAL: "Bút toán đảo" };

function SnapshotSection({ label, rows, who }: { label: string; rows: Record<string, unknown>[]; who(userId: string): string }) {
  const [page, setPage] = useState(0);
  return (
    <View className="gap-2">
      <Text className="font-sans-bold text-[15px] text-ink">{label} · {rows.length}</Text>
      {rows.slice(page * 20, (page + 1) * 20).map((entry, index) => <SnapshotRow key={String(entry.id ?? index)} entry={entry} who={who} />)}
      {rows.length > 20 && (
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-sans text-[12px] text-muted-foreground">Trang {page + 1}/{Math.ceil(rows.length / 20)}</Text>
          {page > 0 && <Button label={`Trang trước · ${label}`} size="sm" variant="outline" onPress={() => setPage(page - 1)} />}
          {(page + 1) * 20 < rows.length && <Button label={`Trang tiếp · ${label}`} size="sm" variant="outline" onPress={() => setPage(page + 1)} />}
        </View>
      )}
    </View>
  );
}

function SnapshotRow({ entry, who }: { entry: Record<string, unknown>; who(userId: string): string }) {
  const txType = typeof entry.transaction_type === "string" ? txLabels[entry.transaction_type] ?? "Giao dịch quỹ" : undefined;
  const member = typeof entry.member_user_id === "string" ? who(entry.member_user_id) : undefined;
  const primary = String(entry.title ?? entry.description ?? entry.reason ?? txType ?? member ?? "Bản ghi");
  return (
    <View className="gap-0.5 rounded-[14px] bg-surface-muted px-3.5 py-2.5">
      <Text className="font-sans-semibold text-[14px] text-ink">{primary}</Text>
      {typeof entry.amount === "string" && <Text className="font-sans-bold text-[14px] text-ink">{money(entry.amount)}</Text>}
      {member && primary !== member && <Text className="font-sans text-[12px] text-muted-foreground">{member}</Text>}
      {typeof entry.status === "string" && <Text className="font-sans text-[12px] text-muted-foreground">{statusLabels[entry.status] ?? "Chưa có thông tin trạng thái"}</Text>}
      {typeof entry.direction === "string" && (
        <Text className="font-sans text-[12px] text-muted-foreground">{entry.direction === "IN" ? "Thu" : "Chi"} · Số dư sau: {money(String(entry.balance_after))}</Text>
      )}
    </View>
  );
}

/**
 * "Trước khi chốt quỹ": the server's own rule list. Every open item is resolved one by one; there
 * is deliberately no bulk waive.
 */
export function ClosureChecklist({ fund, canRequest, locked, follow, onRequest, onOpen }: {
  fund: Fund;
  canRequest: boolean;
  locked: boolean;
  follow: Follow;
  onRequest(): void;
  onOpen(target: ChecklistTarget): void;
}) {
  const { colors } = useTheme();
  const api = useApi();
  const readiness = useResource(useCallback((signal: AbortSignal) => api.finance.closureReadiness(fund.id, signal), [api, fund.id]), fund.status === "OPEN");
  useFollow(follow, readiness.refresh);
  if (fund.status !== "OPEN") return null;
  const items = readiness.data ? closureChecklist(readiness.data) : [];
  const ready = !!readiness.data?.ready;
  return (
    <View className="gap-3 rounded-card border border-border bg-surface p-4">
      <Text accessibilityRole="header" className="font-sans-bold text-[16px] text-ink">Trước khi chốt quỹ</Text>
      <ResourceState loading={readiness.loading} error={readiness.error} hasData={!!readiness.data} onRetry={() => void readiness.reload()} />
      {readiness.data &&
        (ready ? (
          <View className="flex-row items-start gap-2">
            <CircleCheck size={18} color={colors.success} />
            <Text className="flex-1 font-sans-medium text-[14px] leading-[20px] text-success">Mọi khoản đã xử lý xong và số dư bằng 0. Có thể yêu cầu chốt quỹ.</Text>
          </View>
        ) : (
          <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
            Còn {items.length} việc cần xử lý. Mỗi thành viên phải được xử lý riêng; không có thao tác miễn hàng loạt.
          </Text>
        ))}
      {items.map((item) => (
        <View key={item.kind} className="flex-row gap-3 rounded-[14px] bg-surface-muted p-3">
          <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-danger" />
          <View className="flex-1 gap-1">
            <Text className="font-sans-bold text-[15px] text-ink">{item.title}</Text>
            <Text className="font-sans text-[14px] leading-[20px] text-foreground">{item.action}</Text>
            <Text className="font-sans text-[12px] text-muted-foreground">Ai xử lý: {item.owner}</Text>
            <Button label={item.targetLabel} size="sm" variant="outline" className="mt-1" accessibilityLabel={`${item.targetLabel} · ${item.title}`} onPress={() => onOpen(item.target)} />
          </View>
        </View>
      ))}
      {canRequest && <Button label="Yêu cầu chốt quỹ" size="md" disabled={locked || !ready || readiness.loading} onPress={onRequest} />}
    </View>
  );
}
