import { createURL } from "expo-linking";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { useSession } from "@/features/auth/session/session-provider";
import { QUICK_TRANSFER_TITLE } from "@/features/payments/model/quick-transfer";
import { paymentSandboxEnabled } from "@/features/payments/sandbox-config";
import { collectPages } from "@/features/trips/api/pagination";
import { userNamer } from "@/features/trips/model/member-name";
import type { Trip } from "@/features/trips/types";
import { ApiError } from "@/shared/api/api-client";
import { useApi } from "@/shared/api/use-api";
import { getApiBaseUrl } from "@/shared/config/env";
import { useResource } from "@/shared/hooks/use-resource";
import { operationCommitted } from "@/shared/operations/controller";
import { useTripOperation } from "@/shared/operations/use-trip-operation";
import { toast } from "@/shared/ui/toast";
import { financeCommands } from "./api";
import { ClosureSheet } from "./components/closure";
import { FinanceForm } from "./components/finance-form";
import { InstructionSheet } from "./components/instruction-sheet";
import { MomoPaymentSheet, PayosPaymentSheet } from "./components/payment-sheets";
import { fundTotals } from "./expense-categories";
import type { FinanceFormSpec } from "./form-spec";
import { closureActionForm, expenseForm } from "./forms";
import { rebaseCommand } from "./fund-sync";
import { expenseActions, financeActor, instructionStopped } from "./model";
import { PAYOS_ATTEMPT_TITLE, payosReturnPage } from "./payos";
import type { Closure, Contribution, Expense, Fund, PaymentAttempt } from "./types";
import { useFollow, useFundSync } from "./use-fund-sync";

const EXPENSE_TITLES = new Set(["Ghi nhận khoản chi", "Sửa khoản chi", "Tạo khoản chi"]);

/**
 * Everything the fund pages share: the fund and its records, the signed-in member's role, the
 * pending money write, and the sheets that open over the page (forms, QR, payment, closure).
 * `trip` comes from the trip workspace that already loaded it.
 */
export function useFundWorkspace(trip: Trip | undefined, tripId: string) {
  const api = useApi();
  const { profile } = useSession();
  const userId = profile?.id ?? "";
  const operation = useTripOperation(tripId);
  /** `seen` is the fund the form was built from. */
  const [form, setForm] = useState<{ spec: FinanceFormSpec; seen?: Fund }>();
  const [instruction, setInstruction] = useState<Contribution>();
  const [momoAttempt, setMomoAttempt] = useState<PaymentAttempt>();
  const [payosAttempt, setPayosAttempt] = useState<PaymentAttempt>();
  const [payosContribution, setPayosContribution] = useState<Contribution>();
  const [momoContribution, setMomoContribution] = useState<Contribution>();
  const [paymentError, setPaymentError] = useState<string>();
  const [attemptLoading, setAttemptLoading] = useState(false);
  const [closureId, setClosureId] = useState<string>();
  const completedKey = useRef<string | undefined>(undefined);

  const fundResource = useResource(useCallback(async (signal: AbortSignal) => {
    try { return await api.finance.fund(tripId, signal); }
    catch (cause) {
      // 404 means "no fund yet" for a member; the trip itself already proved membership.
      if (cause instanceof ApiError && cause.status === 404) return null;
      throw cause;
    }
  }, [api, tripId]), !!trip && !!userId);
  const fund = fundResource.data ?? undefined;
  const members = useResource(useCallback((signal: AbortSignal) => collectPages((cursor) => api.trips.members(tripId, cursor, signal), signal), [api, tripId]), !!trip);
  const fundId = fund?.id;
  // Trips are small: every list is read whole so the totals, day groups and "you owe" are exact.
  const records = useResource(useCallback(async (signal: AbortSignal) => {
    const [expenses, requests, transactions] = await Promise.all([
      collectPages((cursor) => api.finance.list(fundId!, "expenses", cursor, signal), signal),
      collectPages((cursor) => api.finance.list(fundId!, "contribution-requests", cursor, signal), signal),
      collectPages((cursor) => api.finance.list(fundId!, "transactions", cursor, signal), signal),
    ]);
    return { expenses, requests, transactions, totals: fundTotals(transactions) };
  }, [api, fundId]), !!fundId);
  const handovers = useResource(useCallback((signal: AbortSignal) => api.finance.handovers(fundId!, signal), [api, fundId]), !!fundId);

  const owner = trip?.current_membership.role === "OWNER";
  const archived = trip?.lifecycle === "ARCHIVED";
  const actor = fund ? financeActor(fund, userId, owner, archived) : undefined;
  const locked = operation.locked || fundResource.loading || !!fundResource.error || attemptLoading;
  const who = userNamer(members.data, userId);
  const open = useCallback((spec: FinanceFormSpec) => {
    if (!operation.locked && !fundResource.loading && !fundResource.error) setForm({ spec, seen: fund });
  }, [operation.locked, fundResource.loading, fundResource.error, fund]);

  const showFund = fundResource.setData, showHandovers = handovers.setData;
  // Forms and sheets stay open: they keep their text, and a write is checked against the new figures.
  const sync = useFundSync({
    allowed: fundResource.data !== undefined && !fundResource.loading && !fundResource.error && !operation.locked && !attemptLoading,
    shown: { fund: fundResource.data, handovers: handovers.data },
    read: async (signal) => {
      const [next, steps, closures] = await Promise.all([
        api.finance.fund(tripId, signal),
        // An older server may not list handovers: the fund still updates.
        fundId ? api.finance.handovers(fundId, signal).catch(() => undefined) : undefined,
        fundId && fund?.status === "CLOSING" ? collectPages((cursor) => api.finance.list(fundId, "closures", cursor, signal), signal).catch(() => undefined) : undefined,
      ]);
      return { fund: next, handovers: steps, closures };
    },
    show: (next) => {
      if (next.fund !== undefined) showFund(next.fund);
      if (next.handovers) showHandovers(next.handovers);
    },
  });
  useFollow(sync.follow, members.refresh);
  useFollow(sync.follow, records.refresh);
  const reloadFund = fundResource.reload, reloadMembers = members.reload, reloadRecords = records.reload, reloadHandovers = handovers.reload;
  const refreshMembers = members.refresh, refreshRecords = records.refresh;
  const reload = useCallback(async () => {
    await Promise.all([reloadFund(), reloadMembers(), reloadRecords(), reloadHandovers()]);
    void sync.moved([refreshMembers, refreshRecords]);
  }, [reloadFund, reloadMembers, reloadRecords, reloadHandovers, refreshMembers, refreshRecords, sync]);

  // A committed write: release it, read the fund again and say what happened.
  const completed = operation.pending?.kind === "finance" && operationCommitted(operation.pending) ? operation.pending : undefined;
  const acknowledge = operation.acknowledge, operationBusy = operation.busy, result = operation.result;
  useEffect(() => {
    if (!completed || operationBusy || completedKey.current === completed.key) return;
    // The QR payment sheet releases its own writes and shows its own receipt.
    if (completed.title.startsWith(QUICK_TRANSFER_TITLE)) return;
    completedKey.current = completed.key;
    const attempt = result && typeof result === "object" && "provider" in result ? (result as PaymentAttempt) : undefined;
    void (async () => {
      if (!(await acknowledge())) return;
      if (completed.title === "Góp quỹ qua MoMo Test" && attempt?.provider === "MOMO_SANDBOX") setMomoAttempt(attempt);
      if (completed.title === PAYOS_ATTEMPT_TITLE && attempt?.provider === "PAYOS") setPayosAttempt(attempt);
      await reload();
      if (EXPENSE_TITLES.has(completed.title)) {
        const row = result && typeof result === "object" && "created_by_user_id" in result && "amount" in result && "status" in result ? (result as Expense) : undefined;
        toast.success("Đã lưu khoản chi", {
          title: completed.title,
          action: row && actor && fund && trip && expenseActions(row, actor).includes("edit")
            ? { label: "Sửa tiếp", onPress: () => setForm({ spec: expenseForm(fund, trip.timezone, who(userId), row), seen: fund }) }
            : undefined,
        });
      } else if (completed.title !== PAYOS_ATTEMPT_TITLE && completed.title !== "Góp quỹ qua MoMo Test") {
        if (completed.title === "Nhắc xác nhận chốt quỹ") toast.success("Đã ghi nhận yêu cầu nhắc xác nhận.");
        else toast.success("Đã cập nhật quỹ.", { title: completed.title });
      }
    })();
  }, [completed, operationBusy, acknowledge, reload, result, actor, fund, trip, who, userId]);

  async function finish() {
    if (operation.pending?.kind === "leave" && operationCommitted(operation.pending)) router.dismissTo("/(tabs)/trips");
    else await reload();
  }

  async function payMomo(item: Contribution, retry = false) {
    if (locked || !fund || !actor?.writable) return;
    setPaymentError(undefined); setMomoContribution(item);
    if (!retry && item.latest_payment_attempt_id) {
      setAttemptLoading(true);
      try {
        const previous = await api.finance.attempt(item.latest_payment_attempt_id);
        if (previous.contribution_id !== item.id || previous.amount !== item.amount) throw Error("Thông tin thanh toán không khớp khoản góp.");
        // A VietQR contribution's latest attempt is a payOS checkout; reopen it in its own sheet.
        if (previous.provider === "PAYOS" && previous.environment === "LIVE") { setPayosContribution(item); setPayosAttempt(previous); }
        else if (previous.provider === "MOMO_SANDBOX" && previous.environment === "SANDBOX") setMomoAttempt(previous);
        else throw Error("Thông tin thanh toán không khớp khoản góp.");
      } catch { setPaymentError("Không tải được lần thanh toán trước. Tải lại quỹ rồi thử lại."); }
      finally { setAttemptLoading(false); }
    } else if (paymentSandboxEnabled) {
      setMomoAttempt(undefined);
      await operation.run(financeCommands.paymentAttempt(fund, item));
    }
  }
  /** Real money via payOS; the server reopens a still-valid link instead of creating another. */
  async function payPayos(item: Contribution) {
    if (locked || !fund || !actor?.writable) return;
    setPaymentError(undefined); setInstruction(undefined); setPayosAttempt(undefined); setPayosContribution(item);
    let returnUrl: string;
    try { returnUrl = payosReturnPage(getApiBaseUrl(), createURL("payment-return")); }
    catch { setPaymentError("Không tạo được trang quay lại ứng dụng cho payOS."); return; }
    await operation.run(financeCommands.payosAttempt(fund, item, returnUrl));
  }
  async function actOnClosure(row: Closure, action: "confirm" | "cancel" | "remind") {
    if (locked || archived) return;
    if (action === "cancel") { setClosureId(undefined); open(closureActionForm(row, action)); return; }
    const spec = closureActionForm(row, action);
    if (await operation.run({ ...spec.build({}), title: spec.title })) setClosureId(undefined);
  }
  const closureBlockedReason = operation.locked
    ? "Đóng bản chốt để kiểm tra trạng thái yêu cầu trước ở màn quỹ."
    : locked ? "Đóng bản chốt và tải lại quỹ để cập nhật dữ liệu trước khi xác nhận." : undefined;

  // What an open form or QR is about, as the server has it now.
  const contributions = records.data?.requests.flatMap((request) => request.contributions) ?? [];
  const seenRows = [...contributions, ...(records.data?.expenses ?? []), ...(handovers.data ?? [])];
  const liveInstruction = instruction && (contributions.find((row) => row.id === instruction.id) ?? instruction);

  const sheets = (
    <>
      {form && <FinanceForm spec={form.spec} busy={operation.busy} onSubmit={(input) => operation.submitForm(rebaseCommand(input, form.seen, fund, seenRows))} onClose={() => setForm(undefined)} />}
      {instruction && (
        <InstructionSheet
          contributionId={instruction.id}
          stopped={instructionStopped(liveInstruction!, who)}
          follow={sync.follow}
          onClose={() => setInstruction(undefined)}
          onPayos={!locked && actor?.writable && instruction.member_user_id === userId ? () => void payPayos(liveInstruction!) : undefined}
        />
      )}
      {payosAttempt && (
        <PayosPaymentSheet
          key={payosAttempt.id}
          attempt={payosAttempt}
          onClose={() => setPayosAttempt(undefined)}
          onUpdate={reload}
          onRetry={payosContribution && !locked && actor?.writable ? () => void payPayos(payosContribution) : undefined}
        />
      )}
      {momoAttempt && (
        <MomoPaymentSheet
          key={momoAttempt.id}
          attempt={momoAttempt}
          onClose={() => setMomoAttempt(undefined)}
          onUpdate={reload}
          onRetry={momoContribution && !locked && actor?.writable ? () => void payMomo(momoContribution, true) : undefined}
        />
      )}
      {closureId && (
        <ClosureSheet
          closureId={closureId}
          owner={owner}
          userId={userId}
          who={who}
          writable={!archived && !trip?.current_membership.left_at}
          busy={operation.busy}
          blockedReason={closureBlockedReason}
          follow={sync.follow}
          onClose={() => setClosureId(undefined)}
          onAction={(row, action) => void actOnClosure(row, action)}
        />
      )}
    </>
  );

  return {
    tripId, userId, trip, fund, fundResource, members, records, handovers, operation, actor, owner, archived, locked, who,
    open, reload, finish, follow: sync.follow, paymentError, sheets,
    showInstruction: setInstruction,
    pay: (item: Contribution) => void payMomo(item),
    showClosure: setClosureId,
  };
}

export type FundWorkspace = ReturnType<typeof useFundWorkspace>;
