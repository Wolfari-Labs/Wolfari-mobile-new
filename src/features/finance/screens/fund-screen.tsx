import { router, useLocalSearchParams } from "expo-router";
import { Landmark, Plus, type LucideIcon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { CircleAlert, Clock3, HandCoins, Lock, PiggyBank, Settings2, Users, Wallet } from "@/shared/ui/brand-lucide";
import { paymentSandboxEnabled } from "@/features/payments/sandbox-config";
import { TripPage } from "@/features/trips/components/trip-page";
import { useTrip } from "@/features/trips/hooks/use-trip";
import type { Trip } from "@/features/trips/types";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { OperationBanner } from "@/shared/operations/operation-banner";
import { useTheme } from "@/shared/theme/theme-provider";
import { FlyIn } from "@/shared/ui/arrival";
import { Badge, TONES, type Tone } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { Segmented } from "@/shared/ui/choice";
import { cn } from "@/shared/ui/cn";
import { ResourceState } from "@/shared/ui/resource-state";
import { EmptyScene } from "@/shared/ui/empty-scene";
import { WaterCard } from "../components/water-card";
import { ContributionList, ExpenseList, LedgerList } from "../components/fund-records";
import { contributionRequestForm, enableForm, expenseForm } from "../forms";
import { balanceLabel, contributionRequestBlock, contributionSummary, money } from "../model";
import type { Fund } from "../types";
import { useFollow } from "../use-fund-sync";
import { useFundWorkspace, type FundWorkspace } from "../use-fund-workspace";

type Tab = "expenses" | "contributions" | "ledger";
const TABS: { value: Tab; label: string }[] = [
  { value: "expenses", label: "Chi tiêu" },
  { value: "contributions", label: "Đóng góp" },
  { value: "ledger", label: "Lịch sử" },
];

const sum = (values: string[]) => values.reduce((total, value) => total + BigInt(value || "0"), 0n);

/** Trip section "Quỹ": balance, what you owe, then expenses / contributions / ledger (web FundPage). */
export function FundScreen() {
  const resource = useTrip();
  const ws = useFundWorkspace(resource.data?.trip, resource.id);
  return (
    <>
      <TripPage resource={resource} section="fund" ready={ws.fundResource.data !== undefined} onRefresh={() => Promise.all([resource.reload(), ws.reload()])}>
        {({ trip }) => <FundBody ws={ws} trip={trip} />}
      </TripPage>
      {ws.sheets}
    </>
  );
}

function FundBody({ ws, trip }: { ws: FundWorkspace; trip: Trip }) {
  const { fund, fundResource, members } = ws;
  return (
    <>
      <OperationBanner operation={ws.operation} onFinish={ws.finish} finishLabel="Tải lại quỹ" />
      {ws.paymentError && <Callout icon={CircleAlert} tone="danger" live>{ws.paymentError}</Callout>}
      <ResourceState loading={fundResource.loading} error={fundResource.error} hasData={fundResource.data !== undefined} onRetry={() => void fundResource.reload()} />
      {fund ? (
        <OpenFund ws={ws} fund={fund} trip={trip} />
      ) : (
        fundResource.data === null && (
          <FlyIn>
            <FundIntro
              budget={trip.budget_amount}
              members={members.data?.length}
              canOpen={ws.owner && !ws.archived}
              disabled={ws.locked || !members.data || members.loading || !!members.error}
              onOpen={() => ws.open(enableForm(trip.id, members.data!, ws.userId, trip.budget_amount))}
            />
          </FlyIn>
        )
      )}
    </>
  );
}

function OpenFund({ ws, fund, trip }: { ws: FundWorkspace; fund: Fund; trip: Trip }) {
  const { colors } = useTheme();
  const api = useApi();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.some((item) => item.value === params.tab) ? (params.tab as Tab) : "expenses");
  const { actor, records, userId } = ws;
  const writable = !!actor?.writable;
  const owner = !!actor?.owner, holder = !!actor?.holder;
  const destinations = useResource(useCallback((signal: AbortSignal) => api.finance.destinations(fund.id, signal), [api, fund.id]), (owner || holder) && writable);
  useFollow(ws.follow, destinations.refresh);
  const confirmed = destinations.data?.filter((row) => row.active && row.confirmed_by_holder_at) ?? [];
  const eligible = destinations.data?.filter((row) => paymentSandboxEnabled || row.destination_type === "VIETQR");

  const expenses = records.data?.expenses ?? [];
  const requests = records.data?.requests ?? [];
  const { due: myDue, pending, reported } = contributionSummary(
    requests.filter((request) => request.status === "OPEN").flatMap((request) => request.contributions), userId,
  );
  const awaiting = expenses.filter((item) => item.status === "SUBMITTED");
  const spent = records.data?.totals.spent;
  const contributed = records.data?.totals.contributed;
  const budget = fund.budget_amount && BigInt(fund.budget_amount) > 0n ? BigInt(fund.budget_amount) : undefined;
  const ratio = budget && spent ? Math.min(1, Number((BigInt(spent) * 1000n) / budget) / 1000) : 0;
  // The water is full at the budget, or without one at the most the fund has held.
  const waterFull = budget ? Number(budget) : Math.max(Number(contributed ?? 0), Number(fund.current_balance));
  const recorder = ws.members.data?.find((member) => member.user_id === userId)?.display_name || ws.who(userId);
  const addExpense = () => { setTab("expenses"); ws.open(expenseForm(fund, trip.timezone, recorder)); };
  const roundBlock = owner && writable ? contributionRequestBlock(fund, ws.handovers.data) : undefined;
  // The missing account has its own notice above the buttons.
  const needsAccount = !!destinations.data && !confirmed.length;
  const createRound = !roundBlock && owner && writable && eligible && ws.members.data
    ? () => { setTab("contributions"); ws.open(contributionRequestForm(fund, ws.members.data!, eligible, userId, trip.timezone)); }
    : undefined;
  const manage = (section?: string) => router.push({ pathname: "/trip/[id]/fund-manage", params: section ? { id: trip.id, section } : { id: trip.id } });
  const role = holder ? "Người giữ quỹ" : owner ? "Trưởng nhóm" : "Thành viên";

  return (
    <>
      <FlyIn>
        <View className="flex-row items-center gap-2">
          <Text accessibilityRole="header" className="flex-1 font-sans-extrabold text-[20px] tracking-[-0.4px] text-ink">Quỹ chung</Text>
          <Badge label={role} tone="neutral" />
          <Button label="Quản lý" icon={Settings2} size="sm" variant="outline" accessibilityLabel="Quản lý quỹ" onPress={() => manage()} />
        </View>
      </FlyIn>

      {(fund.status !== "OPEN" || ws.archived) && (
        <Callout icon={Lock} tone={fund.status === "CLOSING" ? "warning" : "neutral"}>
          {fund.status === "CLOSING"
            ? "Đang chốt quỹ: các giao dịch khác và thay đổi thành viên bị khóa. Mở Quản lý › Chốt quỹ để xem, xác nhận hoặc hủy."
            : fund.status === "CLOSED"
              ? "Quỹ đã chốt, không thể góp thêm. Bạn vẫn xem được các đợt góp và lịch sử giao dịch."
              : "Chuyến đi đã lưu trữ: chỉ xem lịch sử."}
        </Callout>
      )}

      {/* Balance: the money in the fund now, how much of the budget is spent. */}
      <FlyIn>
        <WaterCard balance={Number(fund.current_balance)} full={waterFull}>
          {(shown) => (
          <>
          <View className="flex-row items-center gap-2">
            <View className="h-8 w-8 items-center justify-center rounded-[10px] bg-success-soft">
              <PiggyBank size={17} color={colors.success} />
            </View>
            <Text className="flex-1 font-sans-bold text-[14px] text-ink">Số dư quỹ</Text>
            {fund.status === "CLOSING" && <Badge label="Đang chốt" tone="warning" />}
          </View>
          <Text
            selectable
            className={cn("font-sans-extrabold leading-[40px] tracking-[-1px] text-ink",
              fund.current_balance.length > 16 ? "text-[16px]" : fund.current_balance.length > 12 ? "text-[20px]" :
              fund.current_balance.length > 9 ? "text-[26px]" : "text-[34px]")}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {balanceLabel(fund.current_balance, shown)}
          </Text>
          {budget !== undefined && (
            <View className="gap-1.5">
              <View className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                <View style={{ width: `${Math.round(ratio * 100)}%`, backgroundColor: ratio >= 0.9 ? colors.danger : colors.primary }} className="h-2 rounded-full" />
              </View>
              <Text className="font-sans text-[12px] text-muted-foreground">
                {spent === undefined ? "Đang tính thu chi…" : `Đã chi ${money(spent)} / ngân sách ${money(fund.budget_amount)}`}
              </Text>
            </View>
          )}
          {fund.reserved_refund !== "0" && Number(fund.reserved_refund) > 0 && (
            <Text className="font-sans text-[12px] text-muted-foreground">Khả dụng {money(fund.available_balance)} · giữ chỗ hoàn tiền {money(fund.reserved_refund)}</Text>
          )}
          <View className="flex-row flex-wrap gap-2">
            <Figure label="Đã góp" value={contributed} tone="success" />
            <Figure label="Đã chi" value={spent} tone="primary" />
          </View>
          {records.error && <Button label="Tải lại thu chi" size="sm" variant="outline" onPress={() => void records.reload()} />}
          </>
          )}
        </WaterCard>
      </FlyIn>

      {/* What needs you: your open contributions, expenses waiting for the Holder. */}
      <FlyIn>
        <View className="flex-row flex-wrap gap-3">
          <Kpi
            icon={HandCoins}
            tone={myDue > 0n ? "danger" : "success"}
            title="Bạn cần đóng"
            value={records.data ? money(myDue.toString()) : "—"}
            note={!records.data ? "Đang tải…" : [pending ? `${pending} khoản cần đóng` : "", reported ? `${reported} đã báo chuyển, chờ xác nhận` : ""].filter(Boolean).join(" · ") || "Bạn đã góp đủ"}
            onPress={() => setTab("contributions")}
          />
          <Kpi
            icon={Clock3}
            tone="warning"
            title="Chờ duyệt"
            value={records.data ? money(sum(awaiting.map((item) => item.amount)).toString()) : "—"}
            note={`${awaiting.length} khoản chi`}
            onPress={() => setTab("expenses")}
          />
        </View>
      </FlyIn>

      {fund.status === "OPEN" && (owner || holder) && writable && destinations.data && !confirmed.length && (
        <FlyIn>
          <Pressable accessibilityRole="button" onPress={() => manage("destinations")} className="active:opacity-80">
            <Callout icon={Landmark} tone="warning">
              {destinations.data.length
                ? "Tài khoản nhận tiền chưa được người giữ quỹ xác nhận, nên chưa tạo được đợt góp. Chạm để mở Tài khoản nhận tiền."
                : "Quỹ chưa có tài khoản nhận tiền. Chạm để thêm tài khoản, rồi mới tạo được đợt góp."}
            </Callout>
          </Pressable>
        </FlyIn>
      )}

      {(writable || createRound) && fund.status === "OPEN" && (
        <FlyIn>
          <View className="flex-row gap-2.5">
            {writable && <Button label="Ghi khoản chi" icon={Plus} block={false} className="flex-1" disabled={ws.locked} onPress={addExpense} />}
            {owner && writable && !roundBlock && !needsAccount && (
              <Button label="Tạo đợt góp" icon={HandCoins} variant="outline" block={false} className="flex-1" disabled={ws.locked || !createRound || destinations.loading} onPress={createRound} />
            )}
          </View>
          {roundBlock && !needsAccount && <View className="pt-2.5"><Callout icon={Clock3} tone="neutral">{roundBlock}</Callout></View>}
        </FlyIn>
      )}

      <FlyIn>
        <Segmented label="Mục quỹ" options={TABS} value={tab} onChange={setTab} />
      </FlyIn>
      {(!records.data || records.error) && (
        <FlyIn>
          <ResourceState loading={records.loading} error={records.error} hasData={!!records.data} onRetry={() => void records.reload()} />
        </FlyIn>
      )}
      {records.data && actor && (
        tab === "expenses" ? (
          <ExpenseList
            expenses={expenses}
            fund={fund}
            timezone={trip.timezone}
            actor={actor}
            locked={ws.locked}
            members={ws.members.data ?? []}
            who={ws.who}
            open={ws.open}
            onAdd={writable && fund.status === "OPEN" ? addExpense : undefined}
          />
        ) : tab === "contributions" ? (
          <ContributionList
            requests={requests}
            fund={fund}
            timezone={trip.timezone}
            userId={userId}
            actor={actor}
            locked={ws.locked}
            who={ws.who}
            open={ws.open}
            onInstruction={ws.showInstruction}
            onPay={ws.pay}
            onCreate={confirmed.length ? createRound : undefined}
          />
        ) : (
          <LedgerList transactions={records.data.transactions} timezone={trip.timezone} />
        )
      )}
    </>
  );
}

function Figure({ label, value, tone }: { label: string; value?: string; tone: Tone }) {
  const { colors } = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View style={{ backgroundColor: colors[bg], minWidth: value && value.length > 9 ? "100%" : "45%" }} className="flex-1 gap-0.5 rounded-[14px] px-3 py-2.5">
      <Text style={{ color: colors[fg] }} className="font-sans-semibold text-[12px]">{label}</Text>
      <Text selectable className="font-sans-extrabold text-[16px] text-ink" style={{ fontVariant: ["tabular-nums"] }}>
        {value === undefined ? "—" : money(value)}
      </Text>
    </View>
  );
}

function Kpi({ icon: Glyph, tone, title, value, note, onPress }: { icon: LucideIcon; tone: Tone; title: string; value: string; note: string; onPress(): void }) {
  const { colors } = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${value}, ${note}`}
      style={{ minWidth: value.length > 11 ? "100%" : "45%" }}
      onPress={onPress}
      className="flex-1 gap-2 rounded-card border border-border bg-surface p-3.5 active:opacity-80"
    >
      <View className="flex-row items-center gap-2">
        <View style={{ backgroundColor: colors[bg] }} className="h-7 w-7 items-center justify-center rounded-[9px]">
          <Glyph size={15} color={colors[fg]} />
        </View>
        <Text className="flex-1 font-sans-bold text-[13px] text-ink">{title}</Text>
      </View>
      <Text style={{ color: tone === "warning" || tone === "danger" ? colors[fg] : colors.ink, fontVariant: ["tabular-nums"] }} className="font-sans-extrabold text-[20px] tracking-[-0.5px]">
        {value}
      </Text>
      <Text className="font-sans text-[12px] text-muted-foreground">{note}</Text>
    </Pressable>
  );
}

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Wallet, title: "Mở quỹ", text: "Chọn người giữ quỹ và tài khoản nhận tiền." },
  { icon: Users, title: "Gọi góp", text: "Gửi khoản cần đóng cho từng người, app tự nhắc." },
  { icon: HandCoins, title: "Ghi chi và chốt", text: "Ghi từng khoản chi, cuối chuyến chốt sổ cho cả nhóm." },
];

/** Before a fund exists: what it does, the trip budget, and who can open it (web NoFund). */
function FundIntro({ budget, members, canOpen, disabled, onOpen }: { budget?: string | null; members?: number; canOpen: boolean; disabled: boolean; onOpen(): void }) {
  const { colors } = useTheme();
  const share = budget && members && members > 1 ? String(BigInt(budget) / BigInt(members)) : undefined;
  return (
    <View className="items-center gap-4 rounded-card border border-border bg-surface px-5 pb-6 pt-4">
      <EmptyScene name="fund" size={200} />
      <View className="items-center gap-1.5">
        <Text accessibilityRole="header" className="text-center font-sans-extrabold text-[21px] text-ink">Quỹ chung cho cả nhóm</Text>
        <Text className="max-w-[300px] text-center font-sans text-[14px] leading-[21px] text-muted-foreground">
          Góp tiền về một chỗ, ghi lại từng khoản chi và chốt sổ rõ ràng khi chuyến đi kết thúc.
        </Text>
      </View>
      {!!budget && (
        <View className="flex-row gap-2 self-stretch">
          <View className="flex-1 gap-0.5 rounded-[14px] bg-primary-soft px-3 py-2.5">
            <Text className="font-sans-semibold text-[12px] text-primary-soft-foreground">Ngân sách dự kiến</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit className="font-sans-extrabold text-[16px] text-ink">{money(budget)}</Text>
          </View>
          {share && (
            <View className="flex-1 gap-0.5 rounded-[14px] bg-accent-soft px-3 py-2.5">
              <Text className="font-sans-semibold text-[12px] text-accent-soft-foreground">Mỗi người ({members})</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit className="font-sans-extrabold text-[16px] text-ink">~{money(share)}</Text>
            </View>
          )}
        </View>
      )}
      <View className="gap-2 self-stretch">
        {STEPS.map((step, index) => (
          <View key={step.title} className="flex-row items-center gap-3 rounded-[14px] bg-surface-muted p-3">
            <View className="h-7 w-7 items-center justify-center rounded-full bg-primary">
              <Text className="font-sans-bold text-[12px] text-white">{index + 1}</Text>
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="font-sans-bold text-[14px] text-ink">{step.title}</Text>
              <Text className="font-sans text-[12px] leading-[17px] text-muted-foreground">{step.text}</Text>
            </View>
            <step.icon size={18} color={colors.mutedForeground} />
          </View>
        ))}
      </View>
      {canOpen ? (
        <Button label="Mở quỹ nhóm" icon={Plus} disabled={disabled} onPress={onOpen} />
      ) : (
        <Text className={cn("text-center font-sans-medium text-[13px] leading-[19px] text-muted-foreground")}>
          Trưởng nhóm sẽ mở quỹ khi cả nhóm sẵn sàng. Bạn sẽ nhận thông báo khi có yêu cầu góp.
        </Text>
      )}
    </View>
  );
}
