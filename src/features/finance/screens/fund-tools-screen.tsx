import { router } from "expo-router";
import { History, NotebookPen, Plus, ShieldAlert } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { Pencil, Trash2 } from "@/shared/ui/brand-lucide";
import { useResource } from "@/shared/hooks/use-resource";
import { OperationBanner } from "@/shared/operations/operation-banner";
import { Badge, Button, Callout, Card, EmptyState, ResourceState, Screen, Segmented, Text, TopBar } from "@/shared/ui";
import { Disclosure } from "@/shared/ui/disclosure";
import { useApi } from "@/shared/api/use-api";
import { useTrip } from "@/features/trips/hooks/use-trip";
import { money, moneyLabel, required } from "../extended-model";
import type { FinanceFormSpec } from "../form-spec";
import { historyActionLabel, historyActorLabel, historyEntityLabel, historyTimeLabel } from "../history-labels";
import { paymentReviewReason } from "../payment-labels";
import type { AuditEntry, FinancialNote, Fund, PaymentException } from "../types";
import { useFundWorkspace } from "../use-fund-workspace";

type Tab = "notes" | "history" | "payment-exceptions";

const versions = (fund: Fund, row?: { version: number }) => ({ expected_finance_version: fund.finance_version, ...(row ? { expected_version: row.version } : {}) });

function noteForm(fund: Fund, payer: string, row?: FinancialNote): FinanceFormSpec {
  return {
    title: row ? "Sửa khoản ngoài quỹ" : "Thêm khoản ngoài quỹ",
    description: "Chỉ là ghi chú cho nhóm (ví dụ: ai đó tự trả tiền taxi). Không cộng hay trừ số dư quỹ.",
    initial: { description: row?.description ?? "", amount: row?.amount ?? "" },
    fields: [
      { key: "description", label: "Mô tả", multiline: true, max: 10000 },
      { key: "amount", label: "Số tiền (VND, không bắt buộc)", numeric: true, money: true },
    ],
    build: (values) => ({
      kind: "finance",
      title: row ? "Sửa khoản ngoài quỹ" : "Thêm khoản ngoài quỹ",
      method: row ? "PATCH" : "POST",
      path: row ? `/notes/${encodeURIComponent(row.id)}` : `/funds/${encodeURIComponent(fund.id)}/notes`,
      body: {
        description: required(values.description ?? "", 10000),
        amount: values.amount ? money(values.amount) : null,
        ...(row ? {} : { payer_user_id: payer }),
        ...versions(fund, row),
      },
    }),
  };
}

function removeNoteForm(fund: Fund, row: FinancialNote): FinanceFormSpec {
  return {
    title: "Xóa khoản ngoài quỹ",
    description: `“${row.description}” sẽ bị xóa khỏi danh sách. Số dư quỹ không đổi.`,
    destructive: true,
    build: () => ({ kind: "finance", title: "Xóa khoản ngoài quỹ", method: "DELETE", path: `/notes/${encodeURIComponent(row.id)}`, body: versions(fund, row) }),
  };
}

function resolveForm(fund: Fund, row: PaymentException): FinanceFormSpec {
  return {
    title: "Xử lý ngoại lệ thanh toán",
    description: "Chỉ kết luận sau khi đã kiểm tra dữ liệu từ nhà cung cấp. Không suy đoán giao dịch đã thành công.",
    initial: { resolution: "NO_FINANCIAL_EFFECT", linked_attempt_id: row.payment_attempt_id ?? "", reason: "" },
    fields: [
      {
        key: "resolution",
        label: "Kết luận sau đối soát",
        options: [
          { value: "NO_FINANCIAL_EFFECT", label: "Không ảnh hưởng tài chính" },
          { value: "LINKED", label: "Liên kết lần thanh toán" },
        ],
      },
      { key: "linked_attempt_id", label: "Mã lần thanh toán (khi liên kết)" },
      { key: "reason", label: "Lý do", multiline: true, max: 1000 },
    ],
    build: (values) => ({
      kind: "finance",
      title: "Xử lý ngoại lệ thanh toán",
      method: "POST",
      path: `/payment-exceptions/${encodeURIComponent(row.id)}/resolve`,
      body: {
        resolution: values.resolution,
        ...(values.resolution === "LINKED" ? { linked_attempt_id: required(values.linked_attempt_id ?? "") } : {}),
        reason: required(values.reason ?? ""),
        ...versions(fund),
      },
    }),
  };
}

/**
 * Extended fund tools — what the main fund pages do not cover: off-fund notes, the audit history
 * and payment reconciliation for the holder.
 */
export default function FundToolsScreen() {
  const api = useApi();
  const resource = useTrip();
  const trip = resource.data?.trip;
  const ws = useFundWorkspace(trip, resource.id);
  const fund = ws.fund;
  const actor = ws.actor;
  const [tab, setTab] = useState<Tab>("notes");
  const canReconcile = !!actor && (actor.owner || actor.holder);

  const page = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        if (!fund) return { tab, items: [] as unknown[], next: null as string | null };
        const result = await api.finance.list(fund.id, tab, null, signal);
        return { tab, items: result.items as unknown[], next: result.next_cursor };
      },
      [api, fund, tab],
    ),
    !!fund && (tab !== "payment-exceptions" || canReconcile),
  );
  const [more, setMore] = useState<{ tab: Tab; items: unknown[]; next: string | null }>();
  const [loadingMore, setLoadingMore] = useState(false);
  const base = page.data?.tab === tab ? page.data : undefined;
  const extra = more?.tab === tab && base ? more : undefined;
  const items = [...(base?.items ?? []), ...(extra?.items ?? [])];
  const next = extra ? extra.next : base?.next;

  async function loadMore() {
    if (!fund || !next || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await api.finance.list(fund.id, tab, next);
      setMore((old) => ({ tab, items: [...(old?.tab === tab ? old.items : []), ...result.items], next: result.next_cursor }));
    } finally {
      setLoadingMore(false);
    }
  }

  const reload = async () => {
    setMore(undefined);
    await Promise.all([ws.reload(), page.reload()]);
  };
  const editable = !!actor?.writable && !ws.locked;

  return (
    <>
      <Screen onRefresh={() => void reload()} refreshing={page.loading && !!base}>
        <TopBar title="Công cụ quỹ" subtitle={trip?.name} />
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!trip} onRetry={() => void resource.reload()} />
        {trip && (
          <OperationBanner
            operation={ws.operation}
            onFinish={async () => {
              await ws.finish();
              await reload();
            }}
            finishLabel="Tải lại quỹ"
          />
        )}
        {trip && <ResourceState loading={ws.fundResource.loading} error={ws.fundResource.error} hasData={ws.fundResource.data !== undefined} onRetry={() => void ws.fundResource.reload()} />}
        {trip && ws.fundResource.data === null && (
          <EmptyState scene="fund" title="Chuyến đi chưa có quỹ" body="Mở quỹ ở mục Quỹ của chuyến đi trước.">
            <Button label="Mở Quỹ chung" variant="secondary" onPress={() => router.replace({ pathname: "/trip/[id]/fund", params: { id: resource.id } })} />
          </EmptyState>
        )}

        {fund && actor && trip && (
          <>
            <Card className="flex-row items-center gap-3 p-4">
              <View className="flex-1 gap-0.5">
                <Text size="xs" weight="extrabold" tone="muted" className="uppercase tracking-[1.3px]">
                  Số dư quỹ
                </Text>
                <Text weight="extrabold" className="text-[22px] text-ink">
                  {moneyLabel(fund.current_balance)}
                </Text>
              </View>
              <Badge label={[actor.owner && "Trưởng nhóm", actor.holder && "Giữ quỹ"].filter(Boolean).join(" · ") || "Thành viên"} tone="info" />
            </Card>
            {!actor.writable && <Callout tone="neutral">Quỹ hoặc chuyến đi đang ở chế độ chỉ xem.</Callout>}

            <Segmented
              label="Công cụ"
              options={[
                { value: "notes", label: "Ngoài quỹ" },
                { value: "history", label: "Lịch sử" },
                { value: "payment-exceptions", label: "Đối soát" },
              ]}
              value={tab}
              onChange={(value) => {
                setTab(value);
                setMore(undefined);
              }}
            />

            {(tab !== "payment-exceptions" || canReconcile) && <ResourceState loading={page.loading} error={page.error} hasData={!!base} onRetry={() => void page.reload()} />}

            {tab === "notes" && (
              <>
                <Disclosure title="Khoản ngoài quỹ là gì?" points={["Ghi lại khoản ai đó tự trả ngoài quỹ để cả nhóm nắm.", "Không cộng hay trừ số dư quỹ."]} />
                {actor.writable && <Button label="Thêm khoản ngoài quỹ" icon={Plus} size="md" disabled={!editable} onPress={() => ws.open(noteForm(fund, ws.userId))} />}
                {(items as FinancialNote[]).map((note) => (
                  <Card key={note.id} className="gap-2 p-4">
                    <View className="flex-row items-start gap-3">
                      <Text weight="bold" className="flex-1">
                        {note.description}
                      </Text>
                      {note.amount && <Badge label={moneyLabel(note.amount)} tone="sun" />}
                    </View>
                    <Text size="sm" tone="muted">{`Ghi bởi ${ws.who(note.created_by_user_id)}`}</Text>
                    {actor.writable && (actor.owner || note.created_by_user_id === ws.userId) && (
                      <View className="flex-row gap-2">
                        <Button label="Sửa" icon={Pencil} size="sm" variant="outline" disabled={!editable} onPress={() => ws.open(noteForm(fund, ws.userId, note))} />
                        <Button label="Xóa" icon={Trash2} size="sm" variant="dangerSoft" disabled={!editable} onPress={() => ws.open(removeNoteForm(fund, note))} />
                      </View>
                    )}
                  </Card>
                ))}
                {base && !items.length && <EmptyState icon={NotebookPen} title="Chưa có khoản ngoài quỹ" />}
              </>
            )}

            {tab === "history" && (
              <>
                {(items as AuditEntry[]).map((entry) => (
                  <Card key={entry.id} className="gap-1 p-4">
                    <View className="flex-row items-start gap-3">
                      <Text weight="bold" className="flex-1">
                        {historyActionLabel(entry.action)}
                      </Text>
                      <Badge label={historyEntityLabel(entry.entity_type)} tone="neutral" />
                    </View>
                    <Text size="sm" tone="muted">{`${historyActorLabel(entry, ws.who)} · ${historyTimeLabel(entry.occurred_at, trip.timezone)}`}</Text>
                    {entry.reason && <Text size="sm">{entry.reason}</Text>}
                  </Card>
                ))}
                {base && !items.length && <EmptyState icon={History} title="Chưa có lịch sử" />}
              </>
            )}

            {tab === "payment-exceptions" &&
              (canReconcile ? (
                <>
                  {(items as PaymentException[]).map((row) => (
                    <Card key={row.id} className="gap-2 p-4">
                      <View className="flex-row items-start gap-3">
                        <Text weight="bold" className="flex-1">
                          {row.reviewed_at ? "Ngoại lệ đã xử lý" : "Ngoại lệ thanh toán cần xử lý"}
                        </Text>
                        <Badge label={row.reviewed_at ? "Đã đối soát" : "Cần xử lý"} tone={row.reviewed_at ? "success" : "warning"} />
                      </View>
                      <Text size="sm" tone="muted">{`${paymentReviewReason(row.review_reason)} · ${historyTimeLabel(row.received_at, trip.timezone)}`}</Text>
                      {actor.holder && !row.reviewed_at && <Button label="Xử lý ngoại lệ" size="sm" variant="outline" disabled={!editable} onPress={() => ws.open(resolveForm(fund, row))} />}
                    </Card>
                  ))}
                  {base && !items.length && <EmptyState icon={ShieldAlert} title="Không có gì cần đối soát" body="Các thông báo thanh toán bất thường sẽ hiện ở đây." />}
                </>
              ) : (
                <Callout tone="neutral">Chỉ trưởng nhóm và người giữ quỹ xem được đối soát thanh toán.</Callout>
              ))}

            {!!next && <Button label="Tải thêm" variant="outline" size="md" loading={loadingMore} onPress={() => void loadMore()} />}
          </>
        )}
      </Screen>
      {ws.sheets}
    </>
  );
}
