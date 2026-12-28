import type { DeparturePreview, MembershipOperation } from "./types";

const departureBlockers: Record<string, string> = {
  OWNER_MUST_TRANSFER: "Cần chuyển quyền trưởng nhóm trước.",
  ALREADY_LEFT: "Thành viên đã rời chuyến.",
  TRIP_ARCHIVED: "Chuyến đi đã được lưu trữ.",
  CLOSURE_PENDING: "Cần hoàn tất hoặc hủy phiên chốt quỹ trước.",
  OPERATION_IN_PROGRESS: "Nhóm đang có một thao tác khác được xử lý. Hãy thử lại sau.",
  FEATURE_DISABLED: "Hiện chưa thể thay đổi thành viên.",
  TRIP_REVIEW_REQUIRED: "Trưởng nhóm cần kiểm tra trạng thái chuyến đi.",
  FUND_HOLDER: "Cần bàn giao quỹ cho người giữ quỹ mới.",
  HOLDER_HANDOVER_OPEN: "Đang chờ hoàn tất bàn giao quỹ.",
  UNSETTLED_HOLDER_MONEY: "Còn khoản tiền người giữ quỹ cũ phải bàn giao hoặc đối chiếu xong.",
  TRANSFER_REPORTED: "Còn khoản chuyển tiền chưa được xác nhận.",
  PAYMENTS_OPEN: "Còn giao dịch chưa hoàn tất.",
  REFUNDS_OPEN: "Còn khoản hoàn tiền chưa hoàn tất.",
  FINANCE_REVIEW_REQUIRED: "Cần kiểm tra các khoản quỹ trước khi rời chuyến.",
};
/** One sentence per blocker; a kind this version does not know still reads as something to settle. */
export function departureBlockerLines(preview?: DeparturePreview): string[] {
  return (preview?.blockers ?? []).map(({ kind, count }) => {
    const label = Object.hasOwn(departureBlockers, kind) ? departureBlockers[kind] : "Còn việc cần xử lý trước khi rời chuyến.";
    return count > 1 ? `${label} (${count})` : label;
  });
}

export function membershipCommitted(operation?: MembershipOperation) {
  return operation?.state === "SUCCEEDED" && operation.outcome?.status === "COMMITTED";
}
export function membershipPending(operation?: MembershipOperation) {
  return !operation || operation.state === "PROCESSING" || operation.state === "PENDING_RECOVERY";
}
export function membershipMessage(operation?: MembershipOperation): string {
  if (!operation) return "Chưa xác định được kết quả. Kiểm tra trạng thái hoặc gửi lại đúng yêu cầu cũ; không tạo yêu cầu khác.";
  if (membershipCommitted(operation)) return "Thao tác đã hoàn tất trên máy chủ.";
  if ((operation.error_code ?? operation.outcome?.error_code) === "FINANCE_OBLIGATION_BLOCKED") return "Không thể hoàn tất vì thành viên còn nghĩa vụ tài chính cần giải quyết.";
  if (operation.state === "NEEDS_REVIEW") return "Yêu cầu cần bộ phận vận hành kiểm tra. Giữ nguyên yêu cầu này và không gửi yêu cầu mới.";
  if (operation.state === "FAILED") return "Yêu cầu không thành công. Tải lại thông tin nhóm trước khi thực hiện thao tác khác.";
  if (membershipPending(operation)) return "Máy chủ đang xử lý. Thành viên chưa được xác nhận là đã rời nhóm. App sẽ kiểm tra lại khi màn hình đang mở.";
  return "Chưa có xác nhận hoàn tất hợp lệ. Hãy kiểm tra trạng thái lại hoặc liên hệ hỗ trợ.";
}
