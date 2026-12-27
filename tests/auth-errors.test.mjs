import assert from "node:assert/strict";
import test from "node:test";
import { authErrorMessage } from "../src/features/auth/auth-errors.ts";
import { ApiError } from "../src/shared/api/api-client.ts";

test("web origin rejection explains the server configuration instead of asking to retry", () => {
  assert.match(authErrorMessage(new ApiError("EMAIL_VERIFICATION_REQUIRED", "", 403)), /xác minh email/);
  for (const code of ["PERMISSION_DENIED", "REQUEST_FAILED"]) {
    const message = authErrorMessage(new ApiError(code, "Không thể hoàn tất yêu cầu", 403));
    assert.match(message, /từ chối yêu cầu xác thực/);
    assert.doesNotMatch(message, /mật khẩu|thử lại/);
  }
  assert.match(authErrorMessage(new ApiError("UNAUTHENTICATED", "Invalid credentials", 401)), /Email hoặc mật khẩu chưa đúng/);
});

test("login keeps safe local diagnostics while technical errors stay hidden", () => {
  assert.equal(authErrorMessage(new Error("Phản hồi đăng nhập không hợp lệ.")), "Phản hồi đăng nhập không hợp lệ.");
  assert.equal(authErrorMessage(new Error("EXPO_PUBLIC_API_URL is required for production builds.")), "Không thể hoàn tất yêu cầu. Vui lòng thử lại.");
  assert.equal(authErrorMessage(new TypeError("Failed to fetch")), "Không thể hoàn tất yêu cầu. Vui lòng thử lại.");
});
