import { Image } from "expo-image";
import { ArrowDownLeft, ArrowUpRight, FileText } from "lucide-react-native";
import { useEffect, useState } from "react";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";
import { Pressable, Text, View } from "react-native";

import { CalendarClock, CircleAlert, HandCoins, Pencil, Receipt, Share2 } from "@/shared/ui/brand-lucide";
import { dayTitle } from "@/features/trips/model/day-plan";
import type { Membership } from "@/features/trips/types";
import { dateKey } from "@/features/trips/utils";
import { ApiError } from "@/shared/api/api-client";
import { useApi } from "@/shared/api/use-api";
import { presentPrivateFile } from "@/shared/files/private-file";
import { blobDataUrl, privateFileName } from "@/shared/files/private-file-model";
import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { useTheme } from "@/shared/theme/theme-provider";
import { Avatar } from "@/shared/ui/avatar";
import { Badge, IconTile } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { EmptyState } from "@/shared/ui/empty-state";
import { Sheet } from "@/shared/ui/sheet";
import { cn } from "@/shared/ui/cn";
import { paymentSandboxEnabled } from "@/features/payments/sandbox-config";
import { actionLabels, contributionActionLabels, contributionForm, contributionRequestEditForm, expenseActionForm, expenseForm } from "../forms";
import { historyTimeLabel } from "../history-labels";
import { contributionActions, expenseActions, holderChangedNotice, money, previousHolderQuestion, type FinanceActor } from "../model";
import type { Contribution, ContributionRequest, Expense, Fund, Transaction } from "../types";
import type { FinanceFormSpec } from "../form-spec";
import { categoryLook, statusLook } from "./fund-look";
import { AttemptGate } from "./payment-sheets";
import { InfoCard } from "./sheet-parts";

const sum = (values: string[]) => values.reduce((total, value) => total + BigInt(value || "0"), 0n).toString();

function Status({ status }: { status: string }) {
  const look = statusLook(status);
  return <Badge label={look.label} tone={look.tone} />;
}

/* ───────────────────────── Expenses ───────────────────────── */

function ExpenseCard({ row, recorder, fresh, onPress }: { row: Expense; recorder: string; fresh: boolean; onPress(): void }) {
  const { colors } = useTheme();
  const grow = useGrowIn(fresh);
  const look = categoryLook(row.category, row.title);
  const struck = row.status === "REJECTED" || row.status === "REVERSED";
  return (
    <Animated.View style={grow}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${money(row.amount)}, ${statusLook(row.status).label}`}
      accessibilityHint="Mở chi tiết khoản chi"
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-[18px] border border-border bg-surface p-3 active:opacity-80"
    >
      <IconTile icon={look.icon} tone={look.tone} size={44} />
      <View className="min-w-0 flex-1 gap-1">
        <Text numberOfLines={1} className="font-sans-bold text-[15px] text-ink">{row.title}</Text>
        <View className="flex-row flex-wrap items-center gap-x-1.5 gap-y-1">
          <Text numberOfLines={1} className="flex-shrink font-sans text-[12px] text-muted-foreground">{look.label} · {recorder}</Text>
          {row.status !== "CONFIRMED" && <Status status={row.status} />}
          {row.receipt_available && <Receipt size={13} color={colors.mutedForeground} accessibilityLabel="Có chứng từ" />}
        </View>
      </View>
      <Text
        numberOfLines={1}
        className={cn("max-w-[42%] font-sans-extrabold text-[15px]", row.status === "CONFIRMED" ? "text-ink" : "text-muted-foreground", struck && "line-through")}
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {row.status === "CONFIRMED" ? "−" : ""}{money(row.amount)}
      </Text>
    </Pressable>
    </Animated.View>
  );
}

/** A row added while the list is open grows in once the drop has left the balance card. */
function useGrowIn(fresh: boolean) {
  const { reduceMotion, motionReady } = useAccessibilityPreferences();
  const [animate] = useState(fresh);
  const t = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate || !motionReady) return;
    t.set(reduceMotion ? 1 : withDelay(340, withSpring(1, { stiffness: 210, damping: 15, reduceMotion: ReduceMotion.Never })));
  }, [animate, motionReady, reduceMotion, t]);
  return useAnimatedStyle(() => ({ opacity: Math.min(1, t.get() * 2), transform: [{ scale: 0.7 + 0.3 * t.get() }] }));
}

/** Expenses grouped by the day they were paid (web ExpenseList), newest day first. */
export function ExpenseList({ expenses, fund, timezone, actor, locked, members, who, open, onAdd }: {
  expenses: Expense[];
  fund: Fund;
  timezone: string;
  actor: FinanceActor;
  locked: boolean;
  members: Membership[];
  who(userId: string): string;
  open(spec: FinanceFormSpec): void;
  onAdd?: () => void;
}) {
  const [selectedId, setSelected] = useState<string>();
  const selected = expenses.find((row) => row.id === selectedId);
  // Rows there when the list opened came with the page; only later ones are new.
  const [known] = useState(() => new Set(expenses.map((row) => row.id)));
  const recorderOf = (row: Expense) => members.find((member) => member.user_id === row.created_by_user_id)?.display_name || who(row.created_by_user_id);
  if (!expenses.length)
    return (
      <EmptyState icon={Receipt} title="Chưa có khoản chi">
        {onAdd && <Button label="Ghi khoản chi đầu tiên" size="md" onPress={onAdd} />}
      </EmptyState>
    );
  const groups = new Map<string, Expense[]>();
  for (const row of [...expenses].sort((a, b) => Date.parse(b.paid_at ?? b.created_at) - Date.parse(a.paid_at ?? a.created_at))) {
    const day = dateKey(row.paid_at ?? row.created_at, timezone);
    groups.set(day, [...(groups.get(day) ?? []), row]);
  }
  return (
    <View className="gap-5">
      {[...groups].map(([day, rows]) => (
        <View key={day} className="gap-2">
          <View className="flex-row items-baseline justify-between px-1">
            <Text accessibilityRole="header" className="font-sans-bold text-[14px] text-ink">{dayTitle(day)}</Text>
            <Text className="font-sans-semibold text-[12px] text-muted-foreground">
              đã chi {money(sum(rows.filter((row) => row.status === "CONFIRMED").map((row) => row.amount)))}
            </Text>
          </View>
          {rows.map((row) => <ExpenseCard key={row.id} row={row} recorder={recorderOf(row)} fresh={!known.has(row.id)} onPress={() => setSelected(row.id)} />)}
        </View>
      ))}
      {selected && (
        <ExpenseSheet
          row={selected}
          recorder={recorderOf(selected)}
          timezone={timezone}
          actions={expenseActions(selected, actor)}
          locked={locked}
          onClose={() => setSelected(undefined)}
          onAction={(action) => {
            setSelected(undefined);
            open(action === "edit" ? expenseForm(fund, timezone, recorderOf(selected), selected) : expenseActionForm(fund, selected, action, timezone));
          }}
        />
      )}
    </View>
  );
}

const paymentMethods: Record<string, string> = { BANK_TRANSFER: "Chuyển khoản", CASH: "Tiền mặt", OTHER: "Khác" };

function ExpenseSheet({ row, recorder, timezone, actions, locked, onClose, onAction }: {
  row: Expense;
  recorder: string;
  timezone: string;
  actions: ReturnType<typeof expenseActions>;
  locked: boolean;
  onClose(): void;
  onAction(action: ReturnType<typeof expenseActions>[number]): void;
}) {
  const look = categoryLook(row.category, row.title);
  const primary = actions.find((action) => action === "confirm" || action === "submit");
  const rest = actions.filter((action) => action !== primary);
  return (
    <Sheet
      open
      title={row.title}
      description={`${look.label} · ${money(row.amount)}`}
      onClose={onClose}
      footer={actions.length ? (
        <>
          {primary && <Button label={actionLabels[primary]} disabled={locked} onPress={() => onAction(primary)} />}
          {!!rest.length && (
            <View className="flex-row flex-wrap gap-2">
              {rest.map((action) => (
                <Button
                  key={action}
                  label={actionLabels[action]}
                  icon={action === "edit" ? Pencil : undefined}
                  size="md"
                  block={false}
                  className="flex-1"
                  variant={action === "delete" || action === "reject" || action === "reverse" ? "dangerSoft" : "outline"}
                  disabled={locked}
                  onPress={() => onAction(action)}
                />
              ))}
            </View>
          )}
        </>
      ) : undefined}
    >
      <View className="flex-row items-center gap-2">
        <Status status={row.status} />
      </View>
      <InfoCard
        rows={[
          { label: "Số tiền", value: money(row.amount) },
          { label: "Ngày chi", value: historyTimeLabel(row.paid_at ?? row.created_at, timezone) },
          { label: "Người ghi", value: recorder },
          ...(row.payment_method ? [{ label: "Hình thức", value: paymentMethods[row.payment_method] ?? row.payment_method }] : []),
          ...(row.description ? [{ label: "Ghi chú", value: row.description, stacked: true }] : []),
        ]}
      />
      {row.rejected_reason && <Callout icon={CircleAlert} tone="danger">Lý do từ chối: {row.rejected_reason}</Callout>}
      {row.status === "DRAFT" && <Callout tone="info">Khoản chi đang là nháp. Gửi duyệt để người giữ quỹ xác nhận và trừ vào quỹ.</Callout>}
      {row.status === "SUBMITTED" && <Callout tone="warning">Đang chờ người giữ quỹ xác nhận đã chi.</Callout>}
      {row.receipt_available && <ReceiptViewer expenseId={row.id} />}
    </Sheet>
  );
}

/** Re-fetches by expense ID and never exposes an object key or bearer-token URL. */
function ReceiptViewer({ expenseId }: { expenseId: string }) {
  const api = useApi();
  const [state, setState] = useState<{ uri?: string; blob?: Blob; message?: string; loading?: boolean }>({});
  async function load() {
    setState({ loading: true });
    try {
      const blob = await api.finance.expenseReceipt(expenseId);
      privateFileName(blob, "receipt");
      const uri = blob.type === "application/pdf" ? undefined : await blobDataUrl(blob);
      setState({ blob, uri });
    } catch (cause) {
      setState({ message: cause instanceof ApiError && cause.status === 404 ? "Không tìm thấy chứng từ (có thể đã được thay)." : "Không tải được chứng từ; thử lại." });
    }
  }
  async function present(mode: "preview" | "share") {
    if (!state.blob || state.loading) return;
    setState((old) => ({ ...old, loading: true, message: undefined }));
    try { await presentPrivateFile(state.blob, "wolfari-receipt", mode); }
    catch { setState((old) => ({ ...old, message: "Không mở được tệp. Thử tải lại hoặc chọn ứng dụng khác." })); }
    finally { setState((old) => ({ ...old, loading: false })); }
  }
  return (
    <View className="gap-2">
      {!state.blob && <Button label={state.loading ? "Đang tải chứng từ…" : "Xem chứng từ"} icon={Receipt} size="md" variant="outline" disabled={state.loading} onPress={() => void load()} />}
      {state.uri && <Image source={{ uri: state.uri }} style={{ width: "100%", height: 260, borderRadius: 16 }} contentFit="contain" accessibilityLabel="Ảnh chứng từ khoản chi" />}
      {state.blob && (
        <View className="flex-row flex-wrap gap-2">
          {state.blob.type === "application/pdf" && <Button label="Mở PDF" icon={FileText} size="sm" variant="outline" disabled={state.loading} onPress={() => void present("preview")} />}
          <Button label="Tải / chia sẻ" icon={Share2} size="sm" variant="outline" disabled={state.loading} onPress={() => void present("share")} />
          <Button label="Ẩn" size="sm" variant="ghost" disabled={state.loading} onPress={() => setState({})} />
        </View>
      )}
      {state.message && <Text className="font-sans text-[13px] text-danger">{state.message}</Text>}
    </View>
  );
}

/* ───────────────────────── Contributions ───────────────────────── */

function ContributionRow({ item, request, fund, userId, actor, locked, who, open, onInstruction, onPay }: {
  item: Contribution;
  request: ContributionRequest;
  fund: Fund;
  userId: string;
  actor: FinanceActor;
  locked: boolean;
  who(userId: string): string;
  open(spec: FinanceFormSpec): void;
  onInstruction(item: Contribution): void;
  onPay(item: Contribution): void;
}) {
  const allocationActor = { ...actor, writable: actor.writable && request.status === "OPEN" };
  const mine = item.member_user_id === userId;
  const actions = contributionActions(item, allocationActor);
  const payable = allocationActor.writable && mine && item.status === "PENDING" && item.instruction_valid !== false;
  const notice = allocationActor.writable && mine ? holderChangedNotice(item, who) : undefined;
  const question = actions.includes("confirm-received") ? previousHolderQuestion(item, who) : undefined;
  return (
    <View className="gap-2.5 border-t border-border pt-3">
      <View className="flex-row items-center gap-3">
        <Avatar name={who(item.member_user_id)} size={36} ring={false} />
        <View className="min-w-0 flex-1 items-start gap-1">
          <Text numberOfLines={1} className="font-sans-bold text-[14px] text-ink">{mine ? "Khoản đóng của bạn" : who(item.member_user_id)}</Text>
          {item.status === "REVERSED" ? <Badge label="Đã huỷ xác nhận" tone="info" /> : <Status status={item.status} />}
        </View>
        <Text className="font-sans-extrabold text-[15px] text-ink" style={{ fontVariant: ["tabular-nums"] }}>{money(item.amount)}</Text>
      </View>
      {item.waived_reason && <Text className="pl-12 font-sans text-[12px] text-muted-foreground">Lý do miễn: {item.waived_reason}</Text>}
      {item.cancelled_reason && <Text className="pl-12 font-sans text-[12px] text-muted-foreground">Lý do hủy: {item.cancelled_reason}</Text>}
      {item.rejected_reason && <Text className="pl-12 font-sans text-[12px] text-danger">Lý do từ chối gần nhất: {item.rejected_reason}</Text>}
      {notice && <Callout icon={CircleAlert} tone="warning">{notice}</Callout>}
      {question && <Callout icon={CircleAlert} tone="warning">{question}</Callout>}
      {(payable || actions.length > 0) && (
        <View className="flex-row flex-wrap gap-2 pl-12">
          <AttemptGate item={item} locked={locked} onOpen={onPay}>
            {payable && (item.destination_type === "MOMO_SANDBOX"
              ? paymentSandboxEnabled && <Button label="Góp bằng MoMo Test" size="sm" disabled={locked} onPress={() => onPay(item)} />
              : <Button label="Xem QR góp quỹ" size="sm" disabled={locked} onPress={() => onInstruction(item)} />)}
            {actions.map((action) => (
              <Button
                key={action}
                label={contributionActionLabels[action]}
                size="sm"
                variant={action === "waive" || action === "cancel" || action === "reject-transfer" || action === "reverse" ? "ghost" : "outline"}
                accessibilityLabel={`${contributionActionLabels[action]} · ${who(item.member_user_id)} · ${money(item.amount)}`}
                disabled={locked}
                onPress={() => open(contributionForm(fund, item, action, who))}
              />
            ))}
          </AttemptGate>
        </View>
      )}
    </View>
  );
}

/** Contribution rounds (web ContributionList): progress per round, then one row per member. */
export function ContributionList({ requests, fund, timezone, userId, actor, locked, who, open, onInstruction, onPay, onCreate }: {
  requests: ContributionRequest[];
  fund: Fund;
  timezone: string;
  userId: string;
  actor: FinanceActor;
  locked: boolean;
  who(userId: string): string;
  open(spec: FinanceFormSpec): void;
  onInstruction(item: Contribution): void;
  onPay(item: Contribution): void;
  onCreate?: () => void;
}) {
  const { colors } = useTheme();
  if (!requests.length)
    return (
      <EmptyState icon={HandCoins} title="Chưa có đợt góp">
        {onCreate && <Button label="Tạo đợt góp" size="md" onPress={onCreate} />}
      </EmptyState>
    );
  const ordered = [...requests].sort((a, b) => Number(b.status === "OPEN") - Number(a.status === "OPEN") || Date.parse(b.created_at) - Date.parse(a.created_at));
  return (
    <View className="gap-3">
      {ordered.map((row) => {
        const items = row.contributions ?? [];
        const counted = items.filter((item) => item.status !== "CANCELLED" && item.status !== "WAIVED");
        const paid = counted.filter((item) => item.status === "CONFIRMED");
        const ratio = counted.length ? paid.length / counted.length : 0;
        // Your own contribution first, then the rest in their order.
        const people = [...items].sort((a, b) => Number(b.member_user_id === userId) - Number(a.member_user_id === userId));
        return (
          <View key={row.id} className="gap-3 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-start gap-3">
              <View className="min-w-0 flex-1 gap-1">
                <Text numberOfLines={2} className="font-sans-bold text-[16px] leading-[22px] text-ink">{row.title}</Text>
                <View className="flex-row items-center gap-1.5">
                  <CalendarClock size={13} color={colors.mutedForeground} />
                  <Text className="font-sans text-[12px] text-muted-foreground">{row.due_at ? `Hạn ${historyTimeLabel(row.due_at, timezone)}` : "Không đặt hạn"}</Text>
                </View>
              </View>
              {(row.status !== "OPEN" || actor.writable) && <Status status={row.status} />}
            </View>
            {row.note && <Text className="font-sans text-[14px] leading-[20px] text-foreground">{row.note}</Text>}
            {!!counted.length && (
              <View className="gap-2 rounded-[14px] bg-surface-muted p-3">
                <View className="flex-row flex-wrap items-baseline justify-between gap-x-2">
                  <Text className="font-sans-bold text-[13px] text-ink">Đã góp {paid.length}/{counted.length} người</Text>
                  <Text className="font-sans-semibold text-[12px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                    {money(sum(paid.map((item) => item.amount)))} / {money(sum(counted.map((item) => item.amount)))}
                  </Text>
                </View>
                <View className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                  <View style={{ width: `${Math.round(ratio * 100)}%` }} className="h-2 rounded-full bg-success" />
                </View>
              </View>
            )}
            {people.map((item) => (
              <ContributionRow key={item.id} item={item} request={row} fund={fund} userId={userId} actor={actor} locked={locked} who={who} open={open} onInstruction={onInstruction} onPay={onPay} />
            ))}
            {actor.owner && actor.writable && row.status === "OPEN" && (
              <Button label="Sửa đợt góp" icon={Pencil} size="sm" variant="ghost" accessibilityLabel={`Sửa đợt góp ${row.title}`} disabled={locked} onPress={() => open(contributionRequestEditForm(fund, row, timezone))} />
            )}
          </View>
        );
      })}
    </View>
  );
}

/* ───────────────────────── Ledger ───────────────────────── */

const txLabels: Record<Transaction["transaction_type"], string> = { CONTRIBUTION: "Đóng góp", EXPENSE: "Khoản chi", REFUND: "Hoàn tiền", REVERSAL: "Bút toán đảo" };

/** The fund's ledger, newest first: every money movement with the balance after it. */
export function LedgerList({ transactions, timezone }: { transactions: Transaction[]; timezone: string }) {
  const { colors } = useTheme();
  if (!transactions.length) return <EmptyState icon={FileText} title="Chưa có giao dịch" />;
  // Sequences are int64 decimal strings: compare them as BigInt.
  const rows = [...transactions].sort((a, b) => (BigInt(b.sequence) > BigInt(a.sequence) ? 1 : BigInt(b.sequence) < BigInt(a.sequence) ? -1 : 0));
  return (
    <View className="overflow-hidden rounded-card border border-border bg-surface">
      {rows.map((row, index) => {
        const into = row.direction === "IN";
        return (
          <View key={row.id} className={cn("flex-row items-center gap-3 px-4 py-3", index > 0 && "border-t border-border")}>
            <View className={cn("h-9 w-9 items-center justify-center rounded-full", into ? "bg-success-soft" : "bg-surface-muted")}>
              {into ? <ArrowDownLeft size={18} color={colors.success} /> : <ArrowUpRight size={18} color={colors.mutedForeground} />}
            </View>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text numberOfLines={1} className="font-sans-semibold text-[14px] text-ink">{row.reason || txLabels[row.transaction_type]}</Text>
              <Text className="font-sans text-[12px] text-muted-foreground">#{row.sequence} · {txLabels[row.transaction_type]} · {historyTimeLabel(row.created_at, timezone)}</Text>
            </View>
            <View className="items-end gap-0.5">
              <Text className={cn("font-sans-extrabold text-[14px]", into ? "text-success" : "text-ink")} style={{ fontVariant: ["tabular-nums"] }}>
                {into ? "+" : "−"}{money(row.amount)}
              </Text>
              <Text className="font-sans text-[11px] text-muted-foreground">còn {money(row.balance_after)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
