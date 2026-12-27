import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Run the actual web export. Only the CI Gateway is replaced, never a developer's live API.
const app = new URL(process.env.WOLFARI_PREVIEW_URL);
assert.equal(app.hostname, "127.0.0.1");
const browser = await chromium.launch({ channel: process.env.WOLFARI_BROWSER_CHANNEL });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  const errors = [];
  const calls = [];
  const email = "mobile@example.test";
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === app.origin) return route.continue();
    if (url.origin !== "https://ci.invalid") return route.abort();
    const headers = { "Access-Control-Allow-Origin": app.origin, "Access-Control-Allow-Credentials": "true" };
    const reply = (status, json) => route.fulfill({ status, headers, json });
    const reject = (status, code) => reply(status, { error: { code, message: "Fixture", retryable: false }, meta: {} });
    if (url.pathname === "/api/v1/auth/csrf") return reject(401, "UNAUTHENTICATED");
    if (request.method() !== "POST") return reject(404, "RESOURCE_NOT_FOUND");
    calls.push([url.pathname, request.postDataJSON()]);
    if (url.pathname === "/api/v1/auth/login") {
      return calls.length === 1 ? reject(401, "UNAUTHENTICATED") : reject(403, "EMAIL_VERIFICATION_REQUIRED");
    }
    if (url.pathname === "/api/v1/auth/email-verifications")
      return reply(202, { data: { message_code: "REQUEST_ACCEPTED" }, meta: {} });
    if (url.pathname === "/api/v1/auth/email-verifications/confirm")
      return reply(200, { data: { message_code: "REQUEST_ACCEPTED" }, meta: {} });
    return reject(404, "RESOURCE_NOT_FOUND");
  });
  await page.goto(new URL("/sign-in", app).href);
  await page.getByLabel("Email", { exact: true }).fill(email.toUpperCase());
  const password = page.getByLabel("Mật khẩu", { exact: true });
  const login = page.getByRole("button", { name: "Đăng nhập", exact: true });
  await password.fill("wrong-password");
  await login.click();
  await page.getByText(/Email hoặc mật khẩu chưa đúng/).waitFor();
  await password.fill("test-password");
  await login.click();
  await page.waitForURL("**/verify-email?**");
  await page.getByText("Gửi lại mã", { exact: true }).click();
  await page.getByText(/Gửi lại mã sau/).waitFor();
  await page.getByLabel("Mã xác minh 6 số", { exact: true }).fill("012345");
  await page.getByText(/Email đã được xác minh/).waitFor();
  assert.deepEqual(calls, [
    ["/api/v1/auth/login", { email, password: "wrong-password" }],
    ["/api/v1/auth/login", { email, password: "test-password" }],
    ["/api/v1/auth/email-verifications", { email }],
    ["/api/v1/auth/email-verifications/confirm", { email, code: "012345" }],
  ]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
