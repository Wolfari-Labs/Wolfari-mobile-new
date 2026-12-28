import type { Membership } from "../trips/types";
import { memberName } from "../trips/model/member-name.ts";
import { financeCommands as commands } from "./api.ts";
import type { FinanceFormSpec } from "./form-spec";
import { handoverActionLabel, handoverCash, handoverMoneyRows, type HandoverAction, type HandoverViewer } from "./handover.ts";
import { eligibleDestinations, money, parseMoney, previousHolderQuestion, refundPayer, requiredText } from "./model.ts";
import { dateLabel, timeLabel, parseDate, localTimestamp } from "../trips/utils.ts";
import type { BankTransfer, BankTransferResolution, Closure, Contribution, ContributionRequest, Destination, Expense, Fund, HolderHandover, Refund } from "./types";
import type { PaymentQr } from "../payments/model/payment-qr";
import { resolveVietQrBank, validVietQrAccount } from "./vietqr-banks.ts";
import { bankDisplayName } from "./bank-names.ts";

const amountField = { key: "amount", label: "Số tiền (VND)", numeric: true, money: true, max: 19 };
const reasonField = { key: "reason", label: "Lý do", multiline: true, max: 1024 };
const titleField = { key: "title", label: "Nội dung", max: 200 };
const text = requiredText;
const memberOptions = (members: Membership[], self: string) => members.filter(member => !member.left_at).map(member => ({ value: member.user_id, label: `${member.user_id === self ? "Bạn" : memberName(member)}${member.role === "OWNER" ? " · Chủ nhóm" : ""}` }));
type Namer = (userId: string) => string;
const unnamedMember: Namer = () => "Thành viên";
const bankFields = [
  { key: "bank_code", label: "Ngân hàng nhận", max: 30 },
  { key: "account_number", label: "Số tài khoản", max: 19 },
  { key: "account_name", label: "Tên chủ tài khoản", max: 150 },
];
/** Same rules the backend applies before it can issue a VietQR instruction (unknown bank → 409). */
export function bankInput(values: Record<string, string>) {
  const bank = resolveVietQrBank(values.bank_code ?? "");
  if (!bank) throw new Error("Ngân hàng không có trong danh mục VietQR. Chọn ngân hàng trong danh sách hoặc quét QR tài khoản.");
  const account = (values.account_number ?? "").replace(/\s/g, "");
  if (!validVietQrAccount(account)) throw new Error("Số tài khoản VietQR chỉ gồm chữ/số, từ 1 đến 19 ký tự.");
  // Backend resolves `b.code === bankCode.toUpperCase() || b.bin === bankCode`, so mixed-case directory codes use BIN.
  const bank_code = bank.code === bank.code.toUpperCase() ? bank.code : bank.bin;
  return { destination_type: "VIETQR" as const, bank_code, account_number: account,
    account_name: text(values.account_name ?? "", "Tên chủ tài khoản", 150), active: true, is_default: true };
}
/** Fill destination fields from a scanned/pasted VietQR of the receiving account (static or with amount). */
export function destinationFromQr(payment: PaymentQr): Record<string, string> {
  const bank = resolveVietQrBank(payment.bankBin);
  if (!bank) throw new Error(`Ngân hàng BIN ${payment.bankBin} chưa có trong danh mục VietQR của máy chủ.`);
  if (!validVietQrAccount(payment.account)) throw new Error("Tài khoản trong QR không dùng được cho VietQR (chỉ chữ/số, tối đa 19 ký tự).");
  return { bank_code: bank.code, account_number: payment.account, ...(payment.recipientLabel ? { account_name: payment.recipientLabel } : {}) };
}
const destinationScan = { label: "Quét/dán VietQR của tài khoản nhận", fill: destinationFromQr };
const reasonDescription = "Bắt buộc nêu lý do. Thao tác giữ nguyên lịch sử; đảo sổ không tự trả lại tiền ngân hàng.";
export const actionLabels: Record<string, string> = {
  reissue: "Cấp mã mới", amount: "Sửa số tiền", waive: "Miễn khoản góp", cancel: "Hủy", "report-transfer": "Báo đã chuyển tiền", "confirm-received": "Xác nhận đã nhận đủ",
  "reject-transfer": "Từ chối báo chuyển", reverse: "Đảo giao dịch", edit: "Sửa khoản chi", delete: "Xóa khoản chi nháp",
  submit: "Gửi duyệt khoản chi", withdraw: "Rút đề nghị chi", confirm: "Xác nhận đã chi", reject: "Từ chối khoản chi",
  "report-paid": "Báo đã hoàn tiền", "confirm-nonreceipt": "Báo chưa nhận tiền", "request-reversal": "Yêu cầu đảo hoàn tiền", "consent-reversal": "Đồng ý đảo hoàn tiền", "cancel-reversal": "Không đồng ý đảo",
  "assign-verifier": "Chỉ định người kiểm chứng",
};
/** Contributions name these steps their own way; refunds and expenses keep the shared words. */
export const contributionActionLabels: Record<string, string> = {
  ...actionLabels, cancel: "Huỷ khoản góp", reverse: "Huỷ xác nhận đã nhận", "report-transfer": "Tôi đã chuyển", "confirm-received": "Đã nhận",
};
const contributionReasons: Record<string, string> = {
  reissue: "Dùng khi thành viên chưa chuyển tiền và mã cũ không còn dùng được.",
  waive: "Dùng khi người này không cần đóng khoản này nữa.",
  cancel: "Dùng khi khoản thu được tạo nhầm.",
  reverse: "Dùng khi bạn bấm Đã nhận nhầm.",
};
/** `tripBudget` is the trip's planned budget; it only pre-fills the field and stays editable. */
export function enableForm(tripId: string, members: Membership[], self: string, tripBudget?: string | null): FinanceFormSpec {
  const budget = typeof tripBudget === "string" && /^[1-9]\d{0,18}$/.test(tripBudget) ? tripBudget : "";
  return { title: "Mở quỹ nhóm", description: "Người giữ quỹ cần xác nhận tài khoản nhận sau khi mở quỹ.",
    initial: { holder: self, budget }, fields: [{ key: "holder", label: "Người giữ quỹ", options: memberOptions(members, self) }, { ...amountField, key: "budget", label: "Ngân sách dự kiến (VND, có thể để trống)" }, ...bankFields], scan: destinationScan,
    build: values => { if (!members.some(member => member.user_id === values.holder && !member.left_at)) throw new Error("Chọn người giữ quỹ đang tham gia."); return commands.enable(tripId, values.holder, bankInput(values), values.budget?.trim() ? parseMoney(values.budget, true) : undefined); } };
}
export function budgetForm(fund: Fund): FinanceFormSpec {
  return { title: "Cập nhật ngân sách", review: false, submitLabel: "Lưu ngân sách", description: "Ngân sách là dự kiến, không thay đổi số dư đã xác nhận. Để trống để bỏ ngân sách.", initial: { amount: fund.budget_amount ?? "" }, fields: [amountField], build: values => commands.budget(fund, values.amount?.trim() ? parseMoney(values.amount, true) : null) };
}
export function destinationForm(fund: Fund, row?: Destination): FinanceFormSpec {
  return { title: row ? "Sửa tài khoản nhận" : "Thêm tài khoản nhận", description: "Người giữ quỹ cần xác nhận tài khoản này. Tài khoản sẽ là mặc định cho đợt góp mới.",
    initial: { bank_code: row?.bank_code ?? "", account_number: row?.account_number ?? "", account_name: row?.account_name ?? "" }, fields: bankFields, scan: destinationScan,
    build: values => commands.destination(fund, bankInput(values), row) };
}
export function momoDestinationForm(fund: Fund): FinanceFormSpec {
  return { title: 'Thêm MoMo Test', review: false, description: 'Dùng số điện thoại MoMo Test. Người giữ quỹ cần xác nhận trước khi tạo đợt góp thử.', fields: [{ key: 'phone', label: 'Số điện thoại MoMo Test', numeric: true, max: 10 }],
    build: values => {
      const phone = values.phone?.trim();
      if (!phone || !/^0\d{9}$/.test(phone)) throw Error('Nhập số điện thoại MoMo Test gồm 10 chữ số, bắt đầu bằng 0.');
      return commands.destination(fund, { destination_type: 'MOMO_SANDBOX', momo_phone: phone, active: true, is_default: false });
    } };
}
export function contributionRequestForm(fund: Fund, members: Membership[], destinations: Destination[], self: string, timezone = "Asia/Ho_Chi_Minh"): FinanceFormSpec {
  const eligible = eligibleDestinations(destinations);
  return { title: "Tạo đợt góp", description: "Mỗi người sẽ nhận một khoản góp với số tiền trên.",
    initial: { members: "", destination: eligible.find(row => row.is_default)?.id ?? eligible[0]?.id ?? "" },
    fields: [titleField, amountField, { key: "members", label: "Người đóng góp", multiple: true, options: memberOptions(members, self) }, { key: "destination", label: "Tài khoản nhận", options: eligible.map(row => ({ value: row.id, label: row.destination_type === 'MOMO_SANDBOX' ? `MoMo Test · ${row.momo_phone ?? ''}` : row.account_number ? `${bankDisplayName(row.bank_code ?? '')} · ${row.account_number}` : bankDisplayName(row.bank_code ?? '') })) }, { key: "note", label: "Ghi chú (không bắt buộc)", multiline: true }, ...dueFields(timezone)],
    build: values => {
      const due_at = dueAt(values, timezone);
      const selected = [...new Set((values.members ?? "").split(",").filter(Boolean))];
      if (!selected.length || selected.some(user => !members.some(member => member.user_id === user && !member.left_at))) throw new Error("Chọn ít nhất một thành viên đang tham gia.");
      if (!eligible.some(row => row.id === values.destination)) throw new Error("Cần tài khoản nhận đang hoạt động và đã xác nhận.");
      if (eligible.find(row => row.id === values.destination)?.destination_type === 'MOMO_SANDBOX') {
        const amount = BigInt(parseMoney(values.amount ?? ''));
        if (amount < 1000n || amount > 50_000_000n) throw Error('MoMo Test nhận số tiền từ 1.000 đến 50.000.000 VND.');
      }
      return commands.contributionRequest(fund, { title: text(values.title ?? "", "Nội dung", 200), contributions: selected.map(member_user_id => ({ member_user_id, amount: parseMoney(values.amount ?? ""), destination_id: values.destination })), ...(values.note?.trim() ? { note: text(values.note, "Ghi chú") } : {}), ...(due_at ? { due_at } : {}) });
    } };
}
/** Optional due date in the trip timezone; the backend needs an explicit offset and cannot clear it. */
function dueAt(values: Record<string, string>, timezone: string) {
  if (!values.due_date?.trim()) return undefined;
  const date = parseDate(values.due_date);
  const due = date ? localTimestamp(date, values.due_time?.trim() || "23:59", timezone) : undefined;
  if (!due) throw new Error("Hạn đóng không hợp lệ (DD/MM/YYYY, giờ HH:MM).");
  return due;
}
const dueFields = (timezone: string) => [
  { key: "due_date", label: "Hạn đóng (không bắt buộc)", mode: "date" as const },
  { key: "due_time", label: `Giờ hạn đóng (${timezone})`, mode: "time" as const },
];
export function contributionRequestEditForm(fund: Fund, row: ContributionRequest, timezone: string): FinanceFormSpec {
  return { title: "Sửa đợt đóng góp", description: "Số tiền từng người sửa tại từng khoản góp.",
    initial: { title: row.title, note: row.note ?? "", due_date: row.due_at ? dateLabel(row.due_at, timezone) : "", due_time: row.due_at ? timeLabel(row.due_at, timezone) : "" },
    fields: [titleField, { key: "note", label: "Ghi chú", multiline: true }, ...dueFields(timezone)],
    build: values => {
      const due_at = dueAt(values, timezone);
      if (row.due_at && !due_at) throw new Error("Máy chủ không cho xóa hạn đóng đã đặt; hãy chọn hạn mới hoặc giữ nguyên.");
      return commands.updateContributionRequest(fund, row, { title: text(values.title ?? "", "Nội dung", 200), note: values.note ?? "", ...(due_at ? { due_at } : {}) });
    } };
}
export function contributionForm(fund: Fund, row: Contribution, action: Parameters<typeof commands.contribution>[2], who: Namer = unnamedMember): FinanceFormSpec {
  if (action === "reissue") {
    return {
      title: contributionActionLabels.reissue,
      description: contributionReasons.reissue,
      summary: [{ label: "Số tiền", value: money(row.amount) }, { label: "Người góp", value: who(row.member_user_id) }],
      fields: [reasonField],
      build: values => commands.contribution(fund, row, action, { reason: text(values.reason ?? "", "Lý do") }),
    };
  }
  if (action === "confirm-received" && row.previous_holder_confirmation_required) {
    return {
      title: contributionActionLabels[action],
      description: previousHolderQuestion(row, who)!,
      summary: [{ label: "Số tiền", value: money(row.amount) }, { label: "Người góp", value: who(row.member_user_id) }],
      fields: [{ key: "verified", label: "Đối chiếu giao dịch", multiple: true,
        options: [{ value: "yes", label: `Tôi đã nhận lại đủ ${money(row.amount)}` }] }],
      build: values => {
        if (values.verified !== "yes") throw new Error("Cần đối chiếu với người giữ quỹ trước khi xác nhận.");
        return commands.contribution(fund, row, action, { previous_holder_transfer_confirmed: true });
      },
    };
  }
  const reason = ["waive", "cancel", "reject-transfer", "reverse"].includes(action);
  return { title: contributionActionLabels[action], review: false,
    summary: [{ label: action === "amount" ? "Số tiền hiện tại" : "Số tiền", value: money(row.amount) }, { label: "Người góp", value: who(row.member_user_id) }],
    description: contributionReasons[action] ?? (reason ? reasonDescription : action === "confirm-received" ? "Chỉ xác nhận sau khi đối chiếu đã nhận đủ tiền; xác nhận sẽ ghi thu vào sổ quỹ." : action === "report-transfer" ? "Báo đã chuyển chưa làm tăng số dư. Người giữ quỹ sẽ xác nhận khi nhận đủ." : "Chỉ sửa khoản còn chờ; không thay đổi tài khoản nhận đã chốt."),
    initial: { amount: row.amount }, fields: action === "amount" ? [amountField] : reason ? [reasonField] : [], destructive: reason,
    receipt: action === "report-transfer" ? { fundId: fund.id, field: "evidence_object_key" } : undefined,
    build: values => commands.contribution(fund, row, action, action === "amount" ? { amount: parseMoney(values.amount ?? "") } : reason ? { reason: text(values.reason ?? "", "Lý do") } : {}) };
}
export function expenseForm(fund: Fund, timezone: string, recorder: string, row?: Expense): FinanceFormSpec {
  const today = dateLabel(new Date().toISOString(), timezone);
  const initialDate = row?.paid_at ? dateLabel(row.paid_at, timezone) : today;
  return { title: row ? "Sửa khoản chi" : "Ghi nhận khoản chi", review: false, submitLabel: "Lưu khoản chi", description: "Lưu nháp trên máy chủ. Sau đó gửi duyệt; chỉ khi người giữ quỹ xác nhận đã chi mới ghi giảm số dư.",
    expense: { available: fund.available_balance, recorder },
    initial: { title: row?.title ?? "", amount: row?.amount ?? "", category: row?.category ?? "", date: initialDate },
    receipt: { fundId: fund.id, field: "receipt_object_key" },
    build: values => {
      const date = parseDate(values.date ?? "");
      const now = new Date().toISOString();
      const paidAt = date && (values.date === today ? now : localTimestamp(date, "12:00", timezone));
      if (!paidAt) throw new Error("Ngày chi cần theo định dạng DD/MM/YYYY.");
      if (paidAt > now) throw new Error("Ngày chi không được ở tương lai.");
      return commands.expense(fund, { title: text(values.title ?? "", "Ghi chú", 200), amount: parseMoney(values.amount ?? ""), category: values.category?.trim() ? text(values.category, "Danh mục", 80) : null,
        ...(row ? { description: row.description } : {}),
        // An untouched date keeps the exact time already stored.
        ...(row && values.date === initialDate ? {} : { paid_at: paidAt }) }, row);
    } };
}
export function expenseActionForm(fund: Fund, row: Expense, action: Parameters<typeof commands.expenseAction>[2], timezone: string): FinanceFormSpec {
  const reason = action === "reject" || action === "reverse";
  const paidAt = row.paid_at ?? new Date().toISOString();
  return { title: actionLabels[action], review: false, description: `${row.title} · ${money(row.amount)}. ${reason ? reasonDescription : action === "confirm" ? "Chỉ xác nhận khi đã chi thực tế. Khoản chi sẽ trừ vào số dư khả dụng." : "Cập nhật trạng thái đề nghị chi."}`, destructive: reason || action === "delete",
    initial: { date: dateLabel(paidAt, timezone), time: timeLabel(paidAt, timezone), payment_method: row.payment_method ?? "BANK_TRANSFER" },
    fields: reason ? [reasonField] : action === "confirm" ? [{ key: "date", label: "Ngày đã chi", mode: "date" }, { key: "time", label: `Giờ đã chi (${timezone})`, mode: "time" }, { key: "payment_method", label: "Hình thức chi", options: [{ value: "BANK_TRANSFER", label: "Chuyển khoản" }, { value: "CASH", label: "Tiền mặt" }, { value: "OTHER", label: "Khác" }] }] : [],
    build: values => {
      const date = parseDate(values.date ?? "");
      const paid_at = date ? localTimestamp(date, values.time ?? "", timezone) : undefined;
      if (action === "confirm" && !paid_at) throw new Error("Ngày/giờ đã chi không hợp lệ trong múi giờ chuyến đi.");
      return commands.expenseAction(fund, row, action, reason ? { reason: text(values.reason ?? "", "Lý do") } : action === "confirm" ? { paid_at, payment_method: text(values.payment_method ?? "", "Hình thức chi", 30) } : {});
    } };
}
export function refundForm(fund: Fund, members: Membership[], self: string): FinanceFormSpec {
  return { title: "Tạo hoàn tiền", description: "Tiền chỉ ghi chi khi người nhận xác nhận đã nhận; app không chuyển tiền hộ.", fields: [{ key: "member", label: "Người nhận hoàn", options: memberOptions(members, self) }, amountField, reasonField],
    build: values => { if (!members.some(row => row.user_id === values.member && !row.left_at)) throw new Error("Chọn người nhận đang tham gia."); return commands.refund(fund, { member_user_id: values.member, amount: parseMoney(values.amount ?? ""), reason: text(values.reason ?? "", "Lý do") }); } };
}
type RefundAction = Parameters<typeof commands.refundAction>[2];
/** The Holder withdraws a reversal they asked for; the recipient refuses it. Someone who is both withdraws. */
export function refundActionLabel(row: Refund, action: RefundAction | "assign-verifier", holder: boolean) {
  if (action === "cancel" && row.previous_holder_confirmation_required) return "Đã nhận lại tiền";
  if (action === "cancel-reversal" && holder) return "Rút yêu cầu đảo";
  if (action === "assign-verifier" && row.verifier_user_id) return "Đổi người kiểm chứng";
  return actionLabels[action];
}
export function refundActionForm(fund: Fund, row: Refund, action: RefundAction, who: Namer = unnamedMember, userId?: string): FinanceFormSpec {
  const title = refundActionLabel(row, action, fund.holder_user_id === userId);
  const facts = [{ label: "Số tiền", value: money(row.amount) }, { label: "Người nhận", value: who(row.member_user_id) }];
  if (action === "cancel" && row.previous_holder_confirmation_required) {
    const payer = refundPayer(row, who), name = who(row.member_user_id);
    return {
      title,
      description: `${payer} báo đã hoàn ${money(row.amount)} cho ${name} nhưng ${name} chưa nhận được. Chỉ xác nhận khi ${payer} đã đưa lại cho bạn đủ khoản này. Khoản hoàn sẽ được huỷ, tiền ở lại quỹ.`,
      summary: facts,
      fields: [{ key: "verified", label: "Đối chiếu giao dịch", multiple: true,
        options: [{ value: "yes", label: `Tôi đã nhận đủ khoản tiền này từ ${payer}.` }] }, reasonField],
      build: values => {
        if (values.verified !== "yes") throw new Error(`Cần xác nhận bạn đã nhận đủ khoản tiền này từ ${payer}.`);
        return commands.refundAction(fund, row, action, text(values.reason ?? "", "Lý do"), { previous_holder_transfer_confirmed: true });
      },
    };
  }
  if (action === "cancel-reversal") {
    return {
      title, review: false, description: "Khoản hoàn giữ nguyên là đã nhận. Số dư quỹ không đổi.",
      summary: [...facts, ...(row.reversal_reason ? [{ label: "Lý do yêu cầu đảo", value: row.reversal_reason, stacked: true }] : [])],
      fields: [reasonField],
      build: values => commands.refundAction(fund, row, action, text(values.reason ?? "", "Lý do")),
    };
  }
  const reason = ["confirm-nonreceipt", "cancel", "request-reversal", "reverse"].includes(action);
  return { title, review: false, description: `${money(row.amount)} · Người nhận: ${who(row.member_user_id)}. ${action === "reverse" ? (row.reversal_reason ? "Lý do đảo được điền sẵn từ yêu cầu đảo mà người nhận đã đồng ý; giữ nguyên để máy chủ chấp nhận." : "Nhập đúng lý do của yêu cầu đảo đã được người nhận đồng ý.") : action === "consent-reversal" ? `Chỉ đồng ý sau khi đã trao đổi lý do với người giữ quỹ${row.reversal_reason ? ` (lý do: ${row.reversal_reason})` : ""}. Đây là đồng ý đảo sổ, không phải tự thu hồi tiền ngân hàng.` : action === "confirm-received" ? "Chỉ xác nhận sau khi đã kiểm tra tiền thực sự đã được hoàn." : "Người giữ quỹ báo trả; người nhận (hoặc người kiểm chứng) xác nhận đã nhận đủ. Hủy khoản đã báo trả cần người nhận báo chưa nhận trước."}`,
    ...(action === "reverse" && row.reversal_reason ? { initial: { reason: row.reversal_reason } } : {}),
    fields: reason ? [reasonField] : [], destructive: ["cancel", "reverse", "request-reversal"].includes(action),
    build: values => commands.refundAction(fund, row, action, reason ? text(values.reason ?? "", "Lý do") : undefined) };
}
/** Owner = Holder = recipient: another active member must verify the refund (FR-FN07). */
export function refundVerifierForm(fund: Fund, row: Refund, members: Membership[], self: string, who: Namer = unnamedMember): FinanceFormSpec {
  const candidates = memberOptions(members, self).filter(option => option.value !== (row.payer_user_id ?? fund.holder_user_id));
  return { title: actionLabels["assign-verifier"], review: false, description: `${money(row.amount)} · Người nhận: ${who(row.member_user_id)}. Người nhận đồng thời là trưởng nhóm và là người báo chi. Cần một thành viên khác kiểm chứng.`,
    ...(row.verifier_user_id ? { initial: { verifier: row.verifier_user_id } } : {}),
    fields: [{ key: "verifier", label: "Người kiểm chứng", options: candidates }],
    build: values => { if (!candidates.some(option => option.value === values.verifier)) throw new Error("Chọn một thành viên khác người báo chi."); return commands.refundVerifier(fund, row, values.verifier); } };
}
export function handoverCreateForm(fund: Fund, members: Membership[], self: string): FinanceFormSpec {
  const candidates = memberOptions(members, self).filter(option => option.value !== fund.holder_user_id);
  return { title: "Đề cử người giữ quỹ mới", review: false, description: "Người được đề cử phải đồng ý; sau đó người giữ quỹ cũ và mới cùng xác nhận bản chốt số dư. Tiền được giao nhận bên ngoài ứng dụng; số dư sổ quỹ không đổi.",
    fields: [{ key: "holder", label: "Người giữ quỹ mới", options: candidates }],
    build: values => { if (!candidates.some(option => option.value === values.holder)) throw new Error("Chọn thành viên đang tham gia, khác người giữ quỹ hiện tại."); return commands.handover(fund, values.holder); } };
}
export function handoverActionForm(fund: Fund, row: HolderHandover, action: HandoverAction, who: Namer = unnamedMember, viewer?: HandoverViewer): FinanceFormSpec {
  const cash = handoverCash(row), amount = cash === undefined ? "tiền quỹ" : money(cash);
  const reason = action === "cancel" || action === "dispute";
  const old = viewer?.userId === row.old_holder_user_id;
  const description = action === "accept" ? "Hệ thống chốt số tiền cần bàn giao; sau đó hai bên giao nhận tiền và cùng xác nhận."
    : action === "refresh-snapshot" ? "Số liệu quỹ đã thay đổi sau khi chốt. Cập nhật bản chốt rồi cả hai bên xác nhận lại."
    : action === "dispute" ? "Các xác nhận giao/nhận trước đó sẽ được gỡ, bàn giao vẫn mở. Hai bên kiểm tra lại rồi xác nhận lại hoặc huỷ bàn giao."
    : action === "cancel" ? (row.status === "NOMINATED" ? "Người giữ quỹ hiện tại không đổi." : "Người giữ quỹ hiện tại không đổi. Nếu đã đưa tiền cho nhau, hai bên tự trả lại.")
    : old ? `Xác nhận bạn đã giao ${amount} cho ${who(row.new_holder_user_id)}. Khi cả hai bên xác nhận, ${who(row.new_holder_user_id)} trở thành người giữ quỹ.`
    : `Xác nhận bạn đã nhận ${amount} từ ${who(row.old_holder_user_id)}. Khi cả hai bên xác nhận, bạn trở thành người giữ quỹ.`;
  return { title: handoverActionLabel(row, action, viewer), description, review: false,
    ...(action === "confirm" ? { summary: handoverMoneyRows(row) } : {}),
    fields: reason ? [reasonField] : [], destructive: reason,
    build: values => commands.handoverAction(fund, row, action, reason ? text(values.reason ?? "", "Lý do") : undefined) };
}
export const bankTransferResolutionLabels: Record<BankTransferResolution, string> = {
  RETURNED_TO_SENDER: "Đã hoàn lại cho người chuyển",
  HANDLED_IN_APP: "Đã xử lý bằng khoản góp/thao tác trong app",
  NOT_OURS: "Không thuộc quỹ này",
};
/** Holder records how a transfer needing review was handled; it never moves money by itself. */
export function bankTransferResolveForm(fund: Fund, row: BankTransfer): FinanceFormSpec {
  return {
    title: "Đã xử lý giao dịch ngân hàng",
    review: false,
    submitLabel: "Lưu cách xử lý",
    description: `${money(row.amount)} · ${row.content || "không có nội dung"}. Chỉ đánh dấu sau khi đã xử lý xong: hoàn tiền lại cho người chuyển, hoặc xác nhận tay khoản góp tương ứng ở tab Đợt góp. Thao tác này không cộng hay trừ tiền trong quỹ.`,
    initial: { resolution: "RETURNED_TO_SENDER", note: "" },
    fields: [
      { key: "resolution", label: "Cách đã xử lý", options: (Object.keys(bankTransferResolutionLabels) as BankTransferResolution[]).map(value => ({ value, label: bankTransferResolutionLabels[value] })) },
      { key: "note", label: "Ghi chú (bắt buộc, ví dụ: đã chuyển trả 50.000 đ cho An lúc 20:15)", multiline: true, max: 500 },
    ],
    build: values => {
      const resolution = values.resolution as BankTransferResolution;
      if (!(resolution in bankTransferResolutionLabels)) throw new Error("Chọn cách đã xử lý giao dịch.");
      return commands.resolveBankTransfer(fund, row.id, resolution, text(values.note ?? "", "Ghi chú", 500));
    },
  };
}
export function closureForm(fund: Fund): FinanceFormSpec {
  return { title: "Yêu cầu chốt quỹ", description: "Kết thúc thu/chi của quỹ. Cần số dư bằng 0 và xử lý xong các khoản đang chờ. Khi mọi người xác nhận bản chốt, quỹ chỉ còn xem lịch sử và không thể góp thêm.", build: () => commands.closure(fund) };
}
export function closureActionForm(row: Closure, action: "confirm" | "cancel" | "remind"): FinanceFormSpec {
  return { title: action === "confirm" ? "Xác nhận bản chốt quỹ" : action === "cancel" ? "Hủy phiên chốt quỹ" : "Nhắc xác nhận chốt quỹ", review: false, description: action === "confirm" ? "Bạn xác nhận đúng bản chốt đã xem. Người xác nhận cuối sẽ chốt quỹ vĩnh viễn." : action === "cancel" ? "Hủy phiên hiện tại và mở lại quỹ. Phiên đóng mới cần mọi người xác nhận lại." : "Yêu cầu nhắc được ghi nhận; thông báo có thể chưa được gửi ngay.", fields: action === "cancel" ? [reasonField] : [], destructive: action === "cancel", build: values => commands.closureAction(row, action, action === "cancel" ? text(values.reason ?? "", "Lý do") : undefined) };
}
