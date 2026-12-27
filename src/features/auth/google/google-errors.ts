import { ApiError } from "../../../shared/api/api-client.ts";
import { authErrorMessage } from "../auth-errors.ts";
import { GoogleSignInError } from "./google-oauth.ts";

const LOCAL: Record<GoogleSignInError["reason"], string> = {
  cancelled: "Bạn chưa hoàn tất đăng nhập với Google.",
  invalid: "Google trả về kết quả không hợp lệ. Vui lòng thử lại.",
  expired: "Phiên xác thực Google đã hết hạn. Vui lòng thử lại.",
  unavailable: "Đăng nhập Google chỉ dùng được trong bản Wolfari mới cài trên điện thoại. Hãy đăng nhập bằng email.",
};

export function googleErrorMessage(error: unknown): string {
  if (error instanceof GoogleSignInError) return LOCAL[error.reason];
  if (error instanceof ApiError) {
    if (error.reason === "GOOGLE_LINK_REQUIRED")
      return "Email này đã có tài khoản Wolfari. Hãy đăng nhập bằng mật khẩu; muốn dùng Google, hãy liên kết trong Hồ sơ trên web Wolfari.";
    if (error.status === 401 || error.status === 403) return "Tài khoản này chưa thể đăng nhập bằng Google. Vui lòng dùng email.";
    if (error.status === 400) return LOCAL.invalid;
    // 404: this server has no Google configuration.
    if (error.status === 404) return "Máy chủ chưa bật đăng nhập Google. Vui lòng dùng email.";
    if (error.status === 503) return "Không thể kết nối với Google. Hãy thử lại hoặc đăng nhập bằng email.";
  }
  return authErrorMessage(error);
}
