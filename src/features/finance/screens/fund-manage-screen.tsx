import { router, useLocalSearchParams } from "expo-router";
import { Archive, ArrowLeftRight, Landmark, Plus, Undo2, UserRoundCog } from "lucide-react-native";
import { useCallback } from "react";
import { Text, View } from "react-native";

import { CircleAlert } from "@/shared/ui/brand-lucide";
import { paymentSandboxEnabled } from "@/features/payments/sandbox-config";
import { collectPages } from "@/features/trips/api/pagination";
import { useTrip } from "@/features/trips/hooks/use-trip";
import type { Membership, Trip } from "@/features/trips/types";
import { useApi } from "@/shared/api/use-api";
import { useResource } from "@/shared/hooks/use-resource";
import { OperationBanner } from "@/shared/operations/operation-banner";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { EmptyState } from "@/shared/ui/empty-state";
import { ListGroup, ListRow } from "@/shared/ui/list";
import { ResourceState } from "@/shared/ui/resource-state";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";
import { BankTransfers } from "../components/bank-transfers";
import { ClosureChecklist } from "../components/closure";
import { DestinationCard } from "../components/destination-card";
import { statusLook } from "../components/fund-look";
import { InfoCard } from "../components/sheet-parts";
import type { ChecklistTarget } from "../closure-readiness";
import { financeCommands } from "../api";
import type { FinanceFormSpec, SummaryRow } from "../form-spec";
import { actionLabels, budgetForm, closureForm, destinationForm, handoverActionForm, handoverCreateForm, momoDestinationForm, refundActionForm, refundForm, refundVerifierForm } from "../forms";
import { historyTimeLabel } from "../history-labels";
import { money, refundActions, refundConfirmer, type FinanceActor, type RefundContext } from "../model";
import type { Destination, Fund, HolderHandover } from "../types";
import { useFundWorkspace, type FundWorkspace } from "../use-fund-workspace";

type Section = "destinations" | "refunds" | "bank-transfers" | "handovers" | "closures";
const SECTIONS: Record<Section, { title: string; subtitle: string }> = {
  destinations: { title: "Tài khoản nhận tiền", subtitle: "Nơi thành viên chuyển tiền góp quỹ" },
  refunds: { title: "Hoàn tiền", subtitle: "Trả lại tiền cho thành viên" },
  "bank-transfers": { title: "Tiền về", subtitle: "Giao dịch ngân hàng qua SePay" },
  handovers: { title: "Bàn giao quỹ", subtitle: "Đổi người giữ quỹ" },
  closures: { title: "Chốt quỹ", subtitle: "Đối chiếu và đóng quỹ cuối chuyến" },
};

/** Fund management (web "Quản lý" tab): menu without `section`, one panel with it. */
export function FundManageScreen() {
  const { section: raw } = useLocalSearchParams<{ section?: string }>();
  const section = raw && raw in SECTIONS ? (raw as Section) : undefined;
  const resource = useTrip();
  const trip = resource.data?.trip;
  const ws = useFundWorkspace(trip, resource.id);
  const fund = ws.fund;
  const go = (next: Section) => router.push({ pathname: "/trip/[id]/fund-manage", params: { id: resource.id, section: next } });
  return (
    <>
      <Screen refreshing={ws.fundResource.loading && !!fund} onRefresh={() => void ws.reload()}>
        <TopBar title={section ? SECTIONS[section].title : "Quản lý quỹ"} subtitle={trip?.name} />
        <ResourceState loading={resource.loading} error={resource.error} hasData={!!trip} onRetry={() => void resource.reload()} />
        {trip && <OperationBanner operation={ws.operation} onFinish={ws.finish} finishLabel="Tải lại quỹ" />}
        {trip && <ResourceState loading={ws.fundResource.loading} error={ws.fundResource.error} hasData={ws.fundResource.data !== undefined} onRetry={() => void ws.fundResource.reload()} />}
        {trip && ws.fundResource.data === null && <EmptyState scene="fund" title="Chuyến đi chưa có quỹ" body="Mở quỹ ở mục Quỹ của chuyến đi trước." />}
        {trip && fund && ws.actor && (
          section ? (
            <Panel section={section} ws={ws} trip={trip} fund={fund} actor={ws.actor} onTarget={(target) => openTarget(trip.id, target, go)} />
          ) : (
            <Menu ws={ws} fund={fund} actor={ws.actor} onOpen={go} />
          )
        )}
      </Screen>
      {ws.sheets}
    </>
  );
}

function openTarget(tripId: string, target: ChecklistTarget, go: (section: Section) => void) {
  if (target === "contribution-requests") router.navigate({ pathname: "/trip/[id]/fund", params: { id: tripId, tab: "contributions" } });
  else if (target === "expenses") router.navigate({ pathname: "/trip/[id]/fund", params: { id: tripId, tab: "expenses" } });
  else if (target === "fund-tools") router.push({ pathname: "/trip/[id]/fund-tools", params: { id: tripId } });
  else go(target);
}

function Menu({ ws, fund, actor, onOpen }: { ws: FundWorkspace; fund: Fund; actor: FinanceActor; onOpen(section: Section): void }) {
  const status = statusLook(fund.status);
  return (
    <>
      <InfoCard
        rows={[
          { label: "Người giữ quỹ", value: fund.holder_user_id === ws.userId ? "Bạn" : ws.who(fund.holder_user_id) },
          { label: "Ngân sách dự kiến", value: fund.budget_amount ? money(fund.budget_amount) : "Chưa đặt" },
          { label: "Trạng thái", value: <Badge label={status.label} tone={status.tone} /> },
        ]}
      />
      {actor.owner && actor.writable && <Button label="Cập nhật ngân sách" size="md" variant="outline" disabled={ws.locked} onPress={() => ws.open(budgetForm(fund))} />}
      <ListGroup title="Thu tiền">
        <ListRow icon={Landmark} title={SECTIONS.destinations.title} subtitle={SECTIONS.destinations.subtitle} chevron onPress={() => onOpen("destinations")} />
        {(actor.owner || actor.holder) && <ListRow icon={ArrowLeftRight} tone="info" title={SECTIONS["bank-transfers"].title} subtitle={SECTIONS["bank-transfers"].subtitle} chevron onPress={() => onOpen("bank-transfers")} />}
        <ListRow icon={Undo2} tone="sun" title={SECTIONS.refunds.title} subtitle={SECTIONS.refunds.subtitle} chevron onPress={() => onOpen("refunds")} />
      </ListGroup>
      <ListGroup title="Người giữ quỹ và chốt sổ" footer="Bàn giao chỉ đổi người chịu trách nhiệm; số dư không đổi.">
        <ListRow icon={UserRoundCog} tone="accent" title={SECTIONS.handovers.title} subtitle={SECTIONS.handovers.subtitle} chevron onPress={() => onOpen("handovers")} />
        <ListRow icon={Archive} tone="neutral" title={SECTIONS.closures.title} subtitle={SECTIONS.closures.subtitle} chevron onPress={() => onOpen("closures")} />
      </ListGroup>
    </>
  );
}

function Panel({ section, ws, trip, fund, actor, onTarget }: { section: Section; ws: FundWorkspace; trip: Trip; fund: Fund; actor: FinanceActor; onTarget(target: ChecklistTarget): void }) {
  if (section === "destinations") return <Destinations ws={ws} fund={fund} actor={actor} />;
  if (section === "refunds") return <Refunds ws={ws} fund={fund} actor={actor} />;
  if (section === "bank-transfers")
    return actor.owner || actor.holder
      ? <BankTransfers fund={fund} timezone={trip.timezone} holder={actor.holder} writable={actor.writable && !trip.current_membership.left_at} locked={ws.locked} open={ws.open} who={ws.who} />
      : <Callout tone="neutral">Chỉ trưởng nhóm và người giữ quỹ xem được tiền về.</Callout>;
  if (section === "handovers") return <Handovers ws={ws} fund={fund} actor={actor} />;
  return <Closures ws={ws} trip={trip} fund={fund} actor={actor} onTarget={onTarget} />;
}

function destinationSummary(row: Destination): SummaryRow[] {
  return [
    row.bank_code ? { label: "Ngân hàng", value: row.bank_code, bank: true } : { label: "Ví", value: "MoMo Test" },
    { label: row.momo_phone && !row.account_number ? "Số điện thoại" : "Số tài khoản", value: row.account_number ?? row.momo_phone ?? "" },
    ...(row.account_name ? [{ label: "Chủ tài khoản", value: row.account_name }] : []),
  ];
}

function Destinations({ ws, fund, actor }: { ws: FundWorkspace; fund: Fund; actor: FinanceActor }) {
  const api = useApi();
  const version = fund.finance_version;
  const destinations = useResource(useCallback((signal: AbortSignal) => { void version; return api.finance.destinations(fund.id, signal); }, [api, fund.id, version]));
  const open = (spec: FinanceFormSpec) => ws.open(spec);
  return (
    <View className="gap-3">
      {actor.owner && actor.writable && (
        <View className="flex-row flex-wrap gap-2">
          <Button label="Thêm tài khoản nhận" icon={Plus} size="md" block={false} disabled={ws.locked} onPress={() => open(destinationForm(fund))} />
          {paymentSandboxEnabled && <Button label="Thêm MoMo Test" size="md" variant="outline" block={false} disabled={ws.locked} onPress={() => open(momoDestinationForm(fund))} />}
        </View>
      )}
      <ResourceState loading={destinations.loading} error={destinations.error} hasData={!!destinations.data} onRetry={() => void destinations.reload()} />
      {destinations.data?.map((row) => (
        <DestinationCard
          key={row.id}
          row={row}
          canConfirm={actor.writable && !destinations.error && actor.holder && row.active && !row.confirmed_by_holder_at}
          canManage={actor.writable && !destinations.error && actor.owner}
          disabled={ws.locked || destinations.loading}
          onConfirm={() => open({
            title: "Xác nhận tài khoản nhận", submitLabel: "Xác nhận tài khoản", summary: destinationSummary(row),
            description: "Bạn là người giữ quỹ và đã kiểm tra đúng thông tin. Đây không phải xác minh của ngân hàng.",
            build: () => financeCommands.confirmDestination(fund, row),
          })}
          onEdit={() => open(destinationForm(fund, row))}
          onToggle={() => open({
            title: row.active ? "Tắt tài khoản nhận" : "Bật lại tài khoản nhận", submitLabel: row.active ? "Tắt tài khoản" : "Bật lại",
            destructive: row.active, summary: destinationSummary(row),
            description: row.active ? "Các khoản góp cũ vẫn giữ tài khoản đã chốt." : "Người giữ quỹ cần xác nhận lại sau khi bật.",
            build: () => financeCommands.destination(fund, { active: !row.active, is_default: false }, row),
          })}
        />
      ))}
      {destinations.data && !destinations.data.length && (
        <EmptyState
          icon={Landmark}
          title="Chưa có tài khoản nhận tiền"
          body={actor.owner ? "Thêm tài khoản để cả nhóm chuyển khoản góp quỹ." : "Trưởng nhóm sẽ thêm tài khoản để cả nhóm chuyển khoản."}
        />
      )}
    </View>
  );
}

const confirmationModes: Record<string, string> = {
  RECIPIENT: "Người nhận tự xác nhận",
  OWNER: "Trưởng nhóm kiểm chứng thay người nhận (người nhận là người giữ quỹ)",
  ASSIGNED_MEMBER: "Thành viên được chỉ định kiểm chứng độc lập",
  SELF_UNVERIFIED: "Tự xác nhận — chuyến chỉ có một thành viên",
};

function useMembers(ws: FundWorkspace): Membership[] {
  return ws.members.data ?? [];
}

function Refunds({ ws, fund, actor }: { ws: FundWorkspace; fund: Fund; actor: FinanceActor }) {
  const api = useApi();
  const members = useMembers(ws);
  const version = fund.finance_version;
  const refunds = useResource(useCallback((signal: AbortSignal) => {
    void version;
    return collectPages((cursor) => api.finance.list(fund.id, "refunds", cursor, signal), signal);
  }, [api, fund.id, version]));
  const active = members.filter((member) => !member.left_at);
  const context: RefundContext = {
    holderUserId: fund.holder_user_id,
    ownerUserId: active.find((member) => member.role === "OWNER")?.user_id ?? (actor.owner ? ws.userId : null),
    activeMemberCount: active.length,
  };
  return (
    <View className="gap-3">
      <Callout tone="info">Tiền chỉ ghi chi khi người nhận xác nhận đã nhận; Wolfari không chuyển tiền hộ.</Callout>
      {actor.owner && actor.writable && <Button label="Tạo hoàn tiền" icon={Plus} size="md" disabled={ws.locked || !members.length} onPress={() => ws.open(refundForm(fund, members, ws.userId))} />}
      <ResourceState loading={refunds.loading} error={refunds.error} hasData={!!refunds.data} onRetry={() => void refunds.reload()} />
      {refunds.data && !refunds.data.length && <EmptyState icon={Undo2} title="Chưa có hoàn tiền" body="Khi trả lại tiền cho thành viên, khoản hoàn sẽ hiện ở đây." />}
      {refunds.data?.map((row) => {
        const look = statusLook(row.status);
        const confirmer = row.status === "PENDING" || row.status === "HOLDER_REPORTED" ? refundConfirmer(row, context) : undefined;
        return (
          <View key={row.id} className="gap-2 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-0.5">
                <Text className="font-sans-extrabold text-[17px] text-ink">{money(row.amount)}</Text>
                <Text className="font-sans-semibold text-[13px] text-muted-foreground">{row.member_user_id === ws.userId ? "Hoàn cho bạn" : ws.who(row.member_user_id)}</Text>
              </View>
              <Badge label={look.label} tone={look.tone} />
            </View>
            <Text className="font-sans text-[14px] leading-[20px] text-foreground">{row.reason}</Text>
            {row.nonreceipt_confirmed_at && <Callout icon={CircleAlert} tone="warning">Người nhận đã báo chưa nhận tiền.</Callout>}
            {row.reversal_requested_at && (
              <Callout tone="info">
                Đã yêu cầu đảo hoàn tiền · {row.reversal_consented_at ? "người nhận đã đồng ý" : "chờ người nhận đồng ý"}{row.reversal_reason ? ` · lý do: ${row.reversal_reason}` : ""}
              </Callout>
            )}
            {confirmer !== undefined && (
              <Text className="font-sans text-[12px] text-muted-foreground">
                {confirmer ? `Người xác nhận đã nhận: ${confirmer === ws.userId ? "Bạn" : ws.who(confirmer)}` : "Cần trưởng nhóm chỉ định người kiểm chứng trước khi xác nhận."}
              </Text>
            )}
            {row.confirmation_mode && <Text className="font-sans text-[12px] text-muted-foreground">Cách xác nhận: {confirmationModes[row.confirmation_mode] ?? row.confirmation_mode}</Text>}
            <View className="flex-row flex-wrap gap-2">
              {refundActions(row, actor, context).map((action) => (
                <Button
                  key={action}
                  label={action === "assign-verifier" && row.verifier_user_id ? "Đổi người kiểm chứng" : actionLabels[action]}
                  size="sm"
                  variant="outline"
                  accessibilityLabel={`${actionLabels[action]} · ${ws.who(row.member_user_id)} · ${money(row.amount)}`}
                  disabled={ws.locked}
                  onPress={() => ws.open(action === "assign-verifier" ? refundVerifierForm(fund, row, members, ws.userId, ws.who) : refundActionForm(fund, row, action, ws.who))}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const handoverStatus: Record<HolderHandover["status"], string> = {
  NOMINATED: "Chờ người được đề cử đồng ý", ACCEPTED: "Chờ hai bên xác nhận", COMPLETED: "Đã hoàn tất", CANCELLED: "Đã hủy",
};

function Handovers({ ws, fund, actor }: { ws: FundWorkspace; fund: Fund; actor: FinanceActor }) {
  const api = useApi();
  const members = useMembers(ws);
  const version = fund.finance_version;
  const handovers = useResource(useCallback((signal: AbortSignal) => { void version; return api.finance.handovers(fund.id, signal); }, [api, fund.id, version]));
  const active = members.filter((member) => !member.left_at);
  const openHandover = handovers.data?.find((row) => row.status === "NOMINATED" || row.status === "ACCEPTED");
  const userId = ws.userId;
  return (
    <View className="gap-3">
      <InfoCard rows={[{ label: "Người giữ quỹ hiện tại", value: fund.holder_user_id === userId ? "Bạn" : ws.who(fund.holder_user_id) }]} />
      <Text className="px-1 font-sans text-[13px] leading-[19px] text-muted-foreground">
        Bàn giao chỉ đổi người chịu trách nhiệm; tiền được giao nhận bên ngoài ứng dụng và số dư không đổi.
      </Text>
      {actor.owner && actor.writable && !openHandover && !handovers.loading && (
        <Button label="Đề cử người giữ quỹ mới" icon={UserRoundCog} size="md" disabled={ws.locked || active.length < 2} onPress={() => ws.open(handoverCreateForm(fund, members, userId))} />
      )}
      <ResourceState loading={handovers.loading} error={handovers.error} hasData={!!handovers.data} onRetry={() => void handovers.reload()} />
      {handovers.data && !handovers.data.length && <EmptyState icon={UserRoundCog} title="Chưa có lần bàn giao nào" />}
      {handovers.data?.map((row) => {
        const old = row.old_holder_user_id === userId, next = row.new_holder_user_id === userId, party = actor.owner || old || next;
        const pending = row.status === "NOMINATED" || row.status === "ACCEPTED";
        const actions: ("accept" | "refresh-snapshot" | "confirm" | "cancel")[] = [];
        if (actor.writable && pending) {
          if (row.status === "NOMINATED" && next) actions.push("accept");
          if (row.status === "ACCEPTED" && row.snapshot_stale && party) actions.push("refresh-snapshot");
          if (row.status === "ACCEPTED" && !row.snapshot_stale && ((old && !row.old_holder_confirmed_at) || (next && !row.new_holder_confirmed_at))) actions.push("confirm");
          if (party) actions.push("cancel");
        }
        return (
          <View key={row.id} className="gap-2.5 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-start justify-between gap-2">
              <Text className="flex-1 font-sans-bold text-[15px] text-ink">{ws.who(row.old_holder_user_id)} → {ws.who(row.new_holder_user_id)}</Text>
              <Badge label={handoverStatus[row.status]} tone={row.status === "COMPLETED" ? "success" : row.status === "CANCELLED" ? "neutral" : "warning"} />
            </View>
            <Text className="font-sans text-[12px] text-muted-foreground">{historyTimeLabel(row.created_at, "Asia/Ho_Chi_Minh")}</Text>
            {row.snapshot && (
              <InfoCard rows={[{ label: "Số dư khi chốt", value: money(row.snapshot.current_balance) }, { label: "Có thể chi", value: money(row.snapshot.available_balance) }]} />
            )}
            {row.status === "ACCEPTED" && row.snapshot_stale && <Callout tone="warning">Số liệu quỹ đã thay đổi sau khi chốt. Cập nhật bản chốt rồi hai bên xác nhận lại.</Callout>}
            {row.status === "ACCEPTED" && !row.snapshot_stale && (
              <InfoCard
                rows={[
                  { label: "Người giữ quỹ cũ", value: row.old_holder_confirmed_at ? "Đã xác nhận" : "Chưa xác nhận" },
                  { label: "Người giữ quỹ mới", value: row.new_holder_confirmed_at ? "Đã xác nhận" : "Chưa xác nhận" },
                ]}
              />
            )}
            {row.cancellation_reason && <Text className="font-sans text-[13px] text-muted-foreground">Lý do hủy: {row.cancellation_reason}</Text>}
            {!!actions.length && (
              <View className="flex-row flex-wrap gap-2">
                {actions.map((action) => {
                  const spec = handoverActionForm(fund, row, action, ws.who, userId);
                  return <Button key={action} label={spec.title} size="sm" variant={action === "cancel" ? "ghost" : "outline"} disabled={ws.locked} onPress={() => ws.open(spec)} />;
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function Closures({ ws, trip, fund, actor, onTarget }: { ws: FundWorkspace; trip: Trip; fund: Fund; actor: FinanceActor; onTarget(target: ChecklistTarget): void }) {
  const api = useApi();
  const version = fund.finance_version;
  const closures = useResource(useCallback((signal: AbortSignal) => {
    void version;
    return collectPages((cursor) => api.finance.list(fund.id, "closures", cursor, signal), signal);
  }, [api, fund.id, version]));
  return (
    <View className="gap-3">
      {actor.writable && <ClosureChecklist fund={fund} canRequest={actor.owner} locked={ws.locked} onRequest={() => ws.open(closureForm(fund))} onOpen={onTarget} />}
      <Text accessibilityRole="header" className="px-1 pt-1 font-sans-extrabold text-[11px] uppercase tracking-[1.3px] text-muted-foreground">Các lần chốt quỹ</Text>
      <ResourceState loading={closures.loading} error={closures.error} hasData={!!closures.data} onRetry={() => void closures.reload()} />
      {closures.data && !closures.data.length && <EmptyState icon={Archive} title="Chưa có lần chốt quỹ" body="Cuối chuyến, khi mọi khoản đã xử lý và số dư bằng 0, trưởng nhóm yêu cầu chốt quỹ." />}
      {closures.data?.map((row) => {
        const look = statusLook(row.status);
        return (
          <View key={row.id} className="gap-2 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-start justify-between gap-2">
              <Text className="flex-1 font-sans-bold text-[15px] text-ink">Bản chốt · {historyTimeLabel(row.requested_at, trip.timezone)}</Text>
              <Badge label={look.label} tone={look.tone} />
            </View>
            <Text className="font-sans text-[13px] text-muted-foreground">
              {row.confirmations.filter((item) => !!item.confirmed_at).length}/{row.confirmations.length} người đã xác nhận
            </Text>
            {row.cancelled_reason && <Text className="font-sans text-[13px] text-muted-foreground">Lý do hủy: {row.cancelled_reason}</Text>}
            <Button label="Xem bản chốt" size="sm" variant="outline" onPress={() => ws.showClosure(row.id)} />
          </View>
        );
      })}
    </View>
  );
}
