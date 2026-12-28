import { ApiError } from "./api-client.ts";

/** `error.details.reason` of a refused fund or trip change. An unknown reason keeps the general message. */
const conflicts: Record<string, string> = {
  HANDOVER_IN_PROGRESS: "Quỹ đang được bàn giao nên chưa làm được việc này. Hãy thử lại khi bàn giao hoàn tất hoặc được huỷ.",
  HANDOVER_CONFIRMED: "Đã có người xác nhận giao/nhận tiền nên không huỷ ngang được. Nếu xác nhận đó sai, người giao hoặc người nhận hãy báo lại trước.",
  CLOSURE_PENDING: "Quỹ đang chờ chốt nên chưa làm được việc này. Hoàn tất hoặc hủy phiên chốt quỹ rồi thử lại.",
  OPERATION_IN_PROGRESS: "Nhóm đang có một thao tác khác được xử lý. Chờ một lát rồi thử lại.",
  OPERATION_NEEDS_REVIEW: "Một thao tác trước đó của nhóm đang chờ bộ phận vận hành kiểm tra. Chưa thể thay đổi quỹ cho đến khi kiểm tra xong.",
  TRIP_ARCHIVED: "Chuyến đi đã lưu trữ nên chỉ xem được, không thay đổi được quỹ.",
  DESTINATION_HOLDER_CHANGED: "Người giữ quỹ đã đổi nên mã này không còn dùng được. Đừng chuyển theo mã cũ, hãy chờ mã mới.",
  PREVIOUS_HOLDER_CONFIRMATION_REQUIRED: "Khoản này đã qua tay người giữ quỹ trước. Tải lại quỹ, rồi xác nhận bạn đã nhận lại đủ tiền từ họ.",
};

export function errorMessage(error: unknown, fallback = "Chưa thể hoàn tất. Vui lòng thử lại."): string {
  if (error instanceof ApiError) {
    if (error.code === 'PAYMENT_PROVIDER_NOT_CONFIGURED') return 'Máy chủ chưa cấu hình MoMo Test. Cần bộ khóa sandbox và địa chỉ nhận kết quả thanh toán.';
    if (error.reason === "MEMBER_ACTIVE_WATCH_LIMIT") return "Bạn đã có 20 theo dõi đang bật trong chuyến này. Hãy tạm dừng hoặc dừng một theo dõi trước.";
    if (error.reason === "TRIP_ACTIVE_WATCH_LIMIT") return "Chuyến đi đã có 200 theo dõi đang bật. Hãy tạm dừng hoặc dừng bớt trước.";
    if (error.reason === "PROVIDER_QUERY_UNSUPPORTED") return "Nguồn giá vé thật chỉ theo dõi vé một chiều, hạng phổ thông, 1 người lớn. Hãy chỉnh lại chuyến bay.";
    if (error.reason === "PRICE_PROVIDER_NOT_CONFIGURED") return "Máy chủ chưa cấu hình nguồn giá vé thật hoặc chưa bật kiểm tra giá. Vui lòng báo cho quản trị viên.";
    if (error.code === "NETWORK_ERROR") return "Không thể kết nối. Kiểm tra mạng rồi thử lại.";
    if (error.code === "SESSION_CHANGED") return "Phiên đăng nhập vừa thay đổi (app được tải lại hoặc đổi tài khoản). Đợi app đăng nhập xong rồi thử lại.";
    if (error.code === "INVALID_RESPONSE") return "Máy chủ trả phản hồi không đúng định dạng. Kiểm tra trạng thái để biết yêu cầu đã được ghi nhận chưa.";
    if (error.code === "REQUEST_TIMEOUT") return "Chưa nhận được phản hồi. Vui lòng kiểm tra lại trạng thái yêu cầu.";
    if (error.code === "VERSION_CONFLICT") return "Dữ liệu vừa được cập nhật. Tải lại thông tin và kiểm tra trước khi gửi yêu cầu mới.";
    if (error.code === "FINANCE_OBLIGATION_BLOCKED") return "Chưa thể rời hoặc xóa thành viên vì còn nghĩa vụ tài chính cần giải quyết.";
    if (error.reason === "INSUFFICIENT_AVAILABLE_BALANCE") return "Quỹ không đủ số dư khả dụng cho khoản chi này. Cần thêm tiền vào quỹ (đóng góp được xác nhận) rồi xác nhận lại.";
    if (error.code === "STATE_CONFLICT" && error.reason && Object.hasOwn(conflicts, error.reason)) return conflicts[error.reason];
    if (error.code === "STATE_CONFLICT") return "Trạng thái hiện tại chưa cho phép thao tác. Kiểm tra các giao dịch và yêu cầu đang chờ trước khi thử lại.";
    if (error.status === 409) return "Dữ liệu hoặc trạng thái vừa thay đổi. Tải lại rồi kiểm tra trước khi thử lại.";
    if (error.status === 403) return "Bạn chưa có quyền thực hiện thao tác này trong chuyến đi.";
    if (error.status === 404) return "Nội dung không còn khả dụng hoặc bạn không còn là thành viên.";
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    if (error.status >= 500) return "Dịch vụ đang tạm gián đoạn. Bạn có thể thử lại sau.";
    if (error.status === 429) return "Bạn thao tác hơi nhanh. Vui lòng chờ một chút rồi thử lại.";
    if (error.status === 400) return "Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường đã nhập.";
    // Name the status so an unexpected answer can be traced instead of reading as a generic failure.
    if (error.status > 0) return `Máy chủ không chấp nhận yêu cầu (mã ${error.status}). Thử lại sau ít phút.`;
    return fallback;
  }
  // Preserve local Vietnamese validation, while native/transport diagnostics stay internal.
  if (error instanceof Error) {
    const message = error.message.trim();
    const technical = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}|\b[\da-f]{24,}\b|\b[A-Z][A-Z\d]*(?:_[A-Z\d]+)+\b|https?:\/\/|\b(?:Error|Exception|TypeError|SyntaxError|NUL)\b/i;
    if (/[À-ỹĐđ]/u.test(message) && !technical.test(message) && message.length <= 1000)
      return message;
  }
  return fallback;
}
