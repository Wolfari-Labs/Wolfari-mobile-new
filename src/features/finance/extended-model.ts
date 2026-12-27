import type { PaymentInstruction } from './types';
import { parsePaymentQr } from '../payments/model/payment-qr.ts';
import { bankDisplayName } from './bank-names.ts';
export type { Page, Fund, Destination, Contribution, ContributionRequest, Expense, Refund, FinancialNote, Transaction as LedgerEntry, AuditEntry, Closure, PaymentInstruction, PaymentAttempt, PaymentException, FinanceCollections } from './types';

// Extended forms use money as a parser; the primary model's money formats labels.
export function money(value: string, positive = true): string {
  const clean = value.trim();
  if (
    !/^\d{1,19}$/.test(clean) ||
    BigInt(clean) > 9223372036854775807n ||
    (positive && BigInt(clean) === 0n)
  )
    throw Error('Nhập số tiền VND nguyên hợp lệ, không có dấu chấm/phẩy.');
  return BigInt(clean).toString();
}
export function moneyLabel(value: string | null): string {
  return value === null
    ? 'Chưa đặt'
    : `${money(value, false).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;
}
export function required(value: string, max = 1024): string {
  const text = value.trim();
  if (!text || text.includes('\0') || [...text].length > max)
    throw Error(`Vui lòng nhập nội dung (tối đa ${max} ký tự).`);
  return text;
}
export const statusLabel: Record<string, string> = {
  OPEN: 'Đang mở',
  CLOSING: 'Đang chốt',
  PENDING_CONFIRMATIONS: 'Chờ thành viên xác nhận',
  CLOSED: 'Đã đóng',
  PENDING: 'Chờ xử lý',
  TRANSFER_REPORTED: 'Đã báo chuyển',
  CONFIRMED: 'Đã xác nhận',
  WAIVED: 'Được miễn',
  CANCELLED: 'Đã hủy',
  REVERSED: 'Đã đảo bút toán',
  DRAFT: 'Nháp',
  SUBMITTED: 'Chờ duyệt',
  REJECTED: 'Đã từ chối',
  HOLDER_REPORTED: 'Người giữ quỹ đã báo trả',
  COMPLETED: 'Hoàn tất',
  ACTIVE: 'Đang theo dõi',
  PAUSED: 'Tạm dừng',
  EXPIRED: 'Hết hạn',
  STOPPED: 'Đã dừng',
};
/**
 * What the app draws as the VietQR. Given only when the NAPAS payload (checked by the same reader the
 * scanner uses, CRC included) carries exactly this instruction's bank, account, amount and transfer
 * content.
 */
export function instructionQrPayload(instruction: PaymentInstruction): string {
  const parsed = parsePaymentQr(instruction.qr_payload);
  if (
    instruction.environment !== 'LIVE' ||
    !parsed.ok ||
    parsed.payment.bankBin !== instruction.bank_bin ||
    parsed.payment.account !== instruction.account_number ||
    parsed.payment.amount !== instruction.amount ||
    parsed.payment.note !== instruction.reference
  )
    throw Error('Mã QR không khớp hướng dẫn chuyển khoản.');
  return instruction.qr_payload;
}
/**
 * Bank apps that a VietQR deeplink opens with account, amount and note pre-filled
 * (autofill=1 in both https://api.vietqr.io/v2/android-app-deeplinks and
 * .../ios-app-deeplinks, checked 2026-11-10). Other apps only open, without the transfer.
 */
export const AUTOFILL_BANK_APPS: readonly { id: string; name: string }[] = [
  { id: 'mb', name: bankDisplayName('MB') },
  { id: 'icb', name: bankDisplayName('ICB') },
  { id: 'bidv', name: bankDisplayName('BIDV') },
  { id: 'acb', name: bankDisplayName('ACB') },
  { id: 'ocb', name: bankDisplayName('OCB') },
];
/**
 * Bank apps the same deeplink only opens (autofill=0 in the lists above): the person pastes the
 * transfer note Wolfari copied. Kept to widely used apps so the picker stays short.
 */
export const OPEN_ONLY_BANK_APPS: readonly { id: string; name: string }[] = [
  { id: 'vcb', name: bankDisplayName('VCB') },
  { id: 'tcb', name: bankDisplayName('TCB') },
  { id: 'vpb', name: bankDisplayName('VPB') },
  { id: 'tpb', name: bankDisplayName('TPB') },
  { id: 'vib', name: bankDisplayName('VIB') },
  { id: 'shb', name: bankDisplayName('SHB') },
  { id: 'hdb', name: bankDisplayName('HDB') },
  { id: 'seab', name: bankDisplayName('SEAB') },
  { id: 'lpb', name: bankDisplayName('LPB') },
  { id: 'eib', name: bankDisplayName('EIB') },
  { id: 'cake', name: bankDisplayName('CAKE') },
  { id: 'timo', name: 'Timo' },
];
/** https://dl.vietqr.io/pay deeplink for this instruction. The user still confirms in the bank app. */
export function bankAppDeeplink(instruction: Pick<PaymentInstruction, 'environment' | 'bank_code' | 'account_number' | 'amount' | 'reference' | 'recipient_name'>, appId: string, returnUrl: string): string {
  const bank = instruction.bank_code.trim().toLowerCase();
  if (
    instruction.environment !== 'LIVE' ||
    ![...AUTOFILL_BANK_APPS, ...OPEN_ONLY_BANK_APPS].some(app => app.id === appId) ||
    !/^[a-z0-9]{1,20}$/.test(bank) ||
    !/^[A-Za-z0-9]{1,19}$/.test(instruction.account_number) ||
    !/^[1-9]\d{0,12}$/.test(instruction.amount) ||
    !instruction.reference.trim() ||
    // VietQR needs an https return page; an app scheme makes banks drop the filled-in transfer.
    !returnUrl.startsWith('https://')
  )
    throw Error('Không tạo được liên kết mở app ngân hàng cho chỉ dẫn này.');
  const params = new URLSearchParams({
    app: appId,
    ba: `${instruction.account_number}@${bank}`,
    am: instruction.amount,
    tn: instruction.reference,
    url: returnUrl,
  });
  if (instruction.recipient_name.trim()) params.set('bn', instruction.recipient_name.trim());
  return `https://dl.vietqr.io/pay?${params}`;
}
export function sandboxPaymentUrl(raw: string): string {
  const url = new URL(raw);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'test-payment.momo.vn' ||
    url.username ||
    url.password ||
    url.port
  )
    throw Error('Liên kết thanh toán không thuộc MoMo Sandbox.');
  return url.href;
}
