import type { Contribution, Destination, Expense, Fund, HolderHandover, Refund } from "./types";

/** Never round an exact server balance through the floating-point animation. */
export function balanceLabel(balance: string, shown: number) {
  return money(Number.isSafeInteger(Number(balance)) && Number.isSafeInteger(shown) ? String(shown) : balance);
}

export function contributionSummary(rows: Pick<Contribution, "member_user_id" | "status" | "amount">[], userId: string) {
  let due = 0n, pending = 0, reported = 0;
  for (const row of rows) {
    if (row.member_user_id !== userId) continue;
    if (row.status === "PENDING") {
      due += BigInt(row.amount);
      pending++;
    } else if (row.status === "TRANSFER_REPORTED") reported++;
  }
  return { due, pending, reported };
}

const maxMoney = "9223372036854775807";
export function parseMoney(input: string, zero = false): string {
  const value = input.trim();
  if (!/^[0-9]+$/.test(value)) throw new Error("Nhập số tiền VND nguyên, chỉ gồm chữ số (không dấu chấm/phẩy).");
  const canonical = value.replace(/^0+/, "") || "0";
  if ((!zero && canonical === "0") || canonical.length > maxMoney.length || (canonical.length === maxMoney.length && canonical > maxMoney))
    throw new Error("Số tiền phải dương và không vượt 9223372036854775807 VND.");
  return canonical;
}
export function money(value: string | null): string {
  if (value === null) return "Chưa đặt";
  return `${value.replace(/\B(?=(\d{3})+(?!\d))/g, ".")} ₫`;
}
export function requiredText(value: string, label: string, max = 1024): string {
  const text = value.trim();
  if (!text || text.includes("\0") || [...text].length > max) throw new Error(`${label} cần từ 1 đến ${max} ký tự, không chứa ký tự không hợp lệ.`);
  return text;
}
export function eligibleDestinations(rows: Destination[]) {
  return rows.filter(row => row.active && !!row.confirmed_by_holder_at && ["VIETQR", "MOMO_SANDBOX"].includes(row.destination_type));
}
export type FinanceActor = { userId: string; owner: boolean; writable: boolean; holder: boolean };
export function financeActor(fund: Fund, userId: string, owner: boolean, archived: boolean): FinanceActor {
  return { userId, owner, writable: fund.status === "OPEN" && !archived, holder: fund.holder_user_id === userId };
}
// Only expose commands implemented on mobile. The Gateway evaluates each row for this viewer.
function viewerActions<T extends string>(codes: string[], commands: Record<string, T>): T[] {
  return codes.flatMap(code => Object.hasOwn(commands, code) ? [commands[code]] : []);
}
const contributionCommands = {
  UPDATE_AMOUNT: "amount", REISSUE: "reissue", WAIVE: "waive", CANCEL: "cancel", REPORT_TRANSFER: "report-transfer",
  CONFIRM_RECEIVED: "confirm-received", REJECT_TRANSFER: "reject-transfer", REVERSE: "reverse",
} as const;
const expenseCommands = {
  UPDATE: "edit", DELETE: "delete", SUBMIT: "submit", WITHDRAW: "withdraw",
  CONFIRM: "confirm", REJECT: "reject", REVERSE: "reverse",
} as const;
const refundCommands = {
  ASSIGN_VERIFIER: "assign-verifier", REPORT_PAID: "report-paid", CONFIRM_RECEIVED: "confirm-received",
  CONFIRM_NONRECEIPT: "confirm-nonreceipt", CANCEL: "cancel", REQUEST_REVERSAL: "request-reversal",
  CONSENT_REVERSAL: "consent-reversal", CANCEL_REVERSAL: "cancel-reversal", REVERSE: "reverse",
} as const;

export function contributionActions(row: Contribution, actor: FinanceActor) {
  if (!actor.writable) return [];
  if (row.available_actions !== undefined) return viewerActions(row.available_actions, contributionCommands);
  const actions: (typeof contributionCommands)[keyof typeof contributionCommands][] = [];
  if (row.status === "PENDING") {
    if (actor.owner) actions.push("amount", "waive", "cancel");
    if (row.member_user_id === actor.userId) actions.push("report-transfer");
  }
  if (row.status === "TRANSFER_REPORTED" && actor.holder) actions.push("confirm-received", "reject-transfer");
  if (row.status === "CONFIRMED" && actor.holder) actions.push("reverse");
  return actions;
}
export function expenseActions(row: Expense, actor: FinanceActor) {
  if (!actor.writable) return [];
  if (row.available_actions !== undefined) return viewerActions(row.available_actions, expenseCommands);
  const actions: (typeof expenseCommands)[keyof typeof expenseCommands][] = [];
  if (row.status === "DRAFT" && (actor.owner || row.created_by_user_id === actor.userId)) actions.push("edit", "delete", "submit");
  if (row.status === "SUBMITTED") {
    if (row.created_by_user_id === actor.userId) actions.push("withdraw");
    if (actor.holder) actions.push("confirm", "reject");
  }
  if (row.status === "CONFIRMED" && actor.holder) actions.push("reverse");
  return actions;
}
type Namer = (userId: string) => string;
const formerHolder = (row: Contribution, who: Namer) => row.recipient_holder_user_id ? who(row.recipient_holder_user_id) : "người giữ quỹ trước";
/** For the member: the Holder changed after this contribution was issued, so its QR must not be used. */
export function holderChangedNotice(row: Contribution, who: Namer): string | undefined {
  if (row.status !== "PENDING" || row.instruction_valid !== false || row.instruction_invalid_reason !== "DESTINATION_HOLDER_CHANGED") return undefined;
  return `Người giữ quỹ đã đổi. Nếu bạn đã chuyển cho ${formerHolder(row, who)}, hãy bấm Tôi đã chuyển. Nếu chưa, hãy chờ mã mới.`;
}
/** For the new Holder: this money went to the former one. */
export function previousHolderQuestion(row: Contribution, who: Namer): string | undefined {
  if (!row.previous_holder_confirmation_required) return undefined;
  return `${who(row.member_user_id)} đã chuyển ${money(row.amount)} cho ${formerHolder(row, who)}. Bạn đã nhận lại chưa?`;
}
/** Why an open QR must no longer be paid; undefined while it still can be. */
export function instructionStopped(row: Contribution, who: Namer): string | undefined {
  if (row.status !== "PENDING") return "Khoản góp này không còn chờ chuyển tiền. Đừng chuyển theo mã này nữa.";
  if (row.instruction_valid !== false) return undefined;
  return holderChangedNotice(row, who) ?? "Mã này không còn dùng được. Đừng chuyển theo mã cũ, hãy chờ mã mới.";
}
/** Why the Owner cannot open a round now, in the server's judgement. Older servers do not say. */
export function contributionRequestBlock(fund: Fund, handovers: Pick<HolderHandover, "status">[] | undefined): string | undefined {
  if (fund.viewer?.can_create_contribution_request !== false) return undefined;
  return handovers?.some((row) => row.status === "ACCEPTED")
    ? "Đang bàn giao quỹ nên chưa tạo được đợt góp mới. Hãy tạo sau khi bàn giao hoàn tất hoặc được huỷ."
    : "Hiện chưa tạo được đợt góp. Kiểm tra tài khoản nhận tiền đã được người giữ quỹ xác nhận và quỹ không đang bàn giao hoặc chốt.";
}
/** Older responses need the Trip context. After handover, the reporting payer stays the same. */
export type RefundContext = { holderUserId: string; ownerUserId: string | null; activeMemberCount: number };
export function refundConfirmer(row: Refund, ctx: RefundContext): string | null {
  if (row.next_confirmer_user_id !== undefined) return row.next_confirmer_user_id;
  if (row.verifier_required) return null;
  const payer = row.payer_user_id ?? ctx.holderUserId;
  if (row.member_user_id !== payer) return row.member_user_id;
  if (ctx.ownerUserId && ctx.ownerUserId !== payer) return ctx.ownerUserId;
  if (ctx.activeMemberCount === 1) return payer;
  return row.verifier_user_id ?? null;
}
export function refundNeedsVerifier(row: Refund, ctx: RefundContext) {
  if (row.verifier_required !== undefined) return row.verifier_required;
  const payer = row.payer_user_id ?? ctx.holderUserId;
  return row.member_user_id === payer && ctx.ownerUserId === payer && ctx.activeMemberCount > 1
    && (row.status === "PENDING" || row.status === "HOLDER_REPORTED");
}
export function refundActions(row: Refund, actor: FinanceActor, ctx?: RefundContext) {
  if (!actor.writable) return [];
  if (row.available_actions !== undefined) return viewerActions(row.available_actions, refundCommands);
  const actions: (typeof refundCommands)[keyof typeof refundCommands][] = [];
  const self = row.member_user_id === actor.userId;
  if (ctx && actor.owner && refundNeedsVerifier(row, ctx)) actions.push("assign-verifier");
  if (row.status === "PENDING") {
    if (actor.holder) actions.push("report-paid");
    if (actor.owner) actions.push("cancel");
  }
  if (row.status === "HOLDER_REPORTED") {
    if (ctx ? refundConfirmer(row, ctx) === actor.userId : self) actions.push("confirm-received");
    if (self) actions.push("confirm-nonreceipt");
    if (actor.owner && row.nonreceipt_confirmed_at) actions.push("cancel");
  }
  if (row.status === "CONFIRMED") {
    if (actor.holder && !row.reversal_requested_at) actions.push("request-reversal");
    if (self && row.reversal_requested_at && !row.reversal_consented_at) actions.push("consent-reversal");
    if (actor.holder && row.reversal_requested_at && row.reversal_consented_at) actions.push("reverse");
  }
  return actions;
}
/** Who paid this refund; an older server may not say. */
export const refundPayer = (row: Refund, who: Namer) => row.payer_user_id ? who(row.payer_user_id) : "người giữ quỹ trước";
/** For everybody but the Holder: the refund is stuck until the Holder has the money back. */
export function refundReturnNotice(row: Refund, holderUserId: string, userId: string, who: Namer): string | undefined {
  if (!row.previous_holder_confirmation_required || holderUserId === userId) return undefined;
  return `Đang chờ ${who(holderUserId)} nhận lại ${money(row.amount)} từ ${refundPayer(row, who)}.`;
}
export const statusLabels: Record<string, string> = {
  OPEN: "Đang mở", CLOSING: "Đang chốt", CLOSED: "Đã đóng", PENDING: "Đang chờ",
  TRANSFER_REPORTED: "Đã báo chuyển · chờ người giữ quỹ", CONFIRMED: "Đã xác nhận",
  WAIVED: "Được miễn", CANCELLED: "Đã hủy", REVERSED: "Đã đảo sổ", DRAFT: "Nháp trên máy chủ",
  SUBMITTED: "Chờ duyệt", REJECTED: "Bị từ chối", HOLDER_REPORTED: "Đã báo hoàn · chờ người nhận",
  PENDING_CONFIRMATIONS: "Chờ thành viên xác nhận", COMPLETED: "Hoàn tất",
};
