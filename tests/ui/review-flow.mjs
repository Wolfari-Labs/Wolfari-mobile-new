import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Real web export, isolated API fixtures. No requests to a configured live Gateway.
const app = new URL(process.env.WOLFARI_PREVIEW_URL);
assert.equal(app.hostname, "127.0.0.1");
const tripId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const tripPath = "/trips/" + tripId;
const scope = "wolfari.command.watch." + userId + "." + tripId;
const pageOf = (...items) => ({ items, next_cursor: null });
const fundRow = { fund_id: "fund", version: 1, finance_version: 1 };
const balance = "9007199254740993";
const browser = await chromium.launch({ channel: process.env.WOLFARI_BROWSER_CHANNEL });
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  const button = name => page.getByRole("button", { name, exact: true });
  let session = "offline";
  let watchReads = 0, declines = 0;
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === app.origin) return route.continue();
    if (url.origin !== "https://ci.invalid") return route.abort();
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const headers = { "Access-Control-Allow-Origin": app.origin, "Access-Control-Allow-Credentials": "true" };
    const ok = (data, meta = {}) => route.fulfill({ headers, json: { data, meta } });
    const reject = (status, code) => route.fulfill({ status, headers, json: { error: { code, message: "Fixture", retryable: false }, meta: {} } });
    if (path === "/auth/csrf") {
      if (session === "offline") return route.abort("internetdisconnected");
      return session === "guest" ? reject(401, "UNAUTHENTICATED") : ok({ csrf_token: "fixture" });
    }
    if (path === "/auth/refresh") return ok({
      access_token: "fixture", token_type: "Bearer", expires_in: 900, profile: { id: userId, full_name: "Test", email: "test@example.test" },
    });
    if (path === "/me/invitations" || path === "/trips") return ok(pageOf());
    if (path === "/invitations/preview") return ok({
      id: "invitation", trip_name: "Đà Nẵng", status: "PENDING", expires_at: "2099-03-01T00:00:00Z",
    });
    if (path === "/invitations/decline") {
      declines++;
      return ok({ status: "DECLINED" });
    }
    if (path === tripPath) return ok({
      id: tripId, name: "Đà Nẵng", start_at: "2027-02-01T00:00:00Z", end_at: "2027-02-03T00:00:00Z",
      timezone: "Asia/Ho_Chi_Minh", lifecycle: "UPCOMING", current_membership: { role: "MEMBER", left_at: null },
      permissions: { can_invite: false, can_read: true },
    });
    if (path === tripPath + "/price-watches" && request.method() === "GET") {
      watchReads++;
      return ok([], { next_cursor: null });
    }
    if (path === tripPath + "/plan") return ok({ plan_version: 1, activities: [], permissions: { can_read: true } });
    if (path === tripPath + "/members") return ok(pageOf());
    if (path === tripPath + "/fund") return ok({
      id: "fund", trip_id: tripId, status: "OPEN", currency: "VND", holder_user_id: "other", finance_version: 1,
      reserved_refund: "0", current_balance: balance, available_balance: balance,
    });
    if (path === "/funds/fund/contribution-requests") return ok(pageOf({
      ...fundRow, id: "request", status: "OPEN", contributions: [
        { ...fundRow, id: "due", member_user_id: userId, amount: "9876543210", status: "PENDING" },
        { ...fundRow, id: "reported", member_user_id: userId, amount: "100000", status: "TRANSFER_REPORTED" },
      ],
    }));
    if (path === "/funds/fund/expenses" || path === "/funds/fund/transactions") return ok(pageOf());
    return reject(404, "RESOURCE_NOT_FOUND");
  });

  await page.goto(app.href);
  await page.getByText("Chưa kết nối được Wolfari").waitFor();
  session = "guest";
  await button("Thử lại").click();
  await page.getByText("Chưa kết nối được Wolfari").waitFor({ state: "hidden" });
  await page.goto(new URL("/sign-up", app).href);
  const name = page.getByLabel("Họ và tên", { exact: true });
  await name.fill("Đặng An");
  for (const title of ["Điều khoản sử dụng", "Chính sách bảo mật"]) {
    await page.getByRole("link", { name: title, exact: true }).last().click();
    await page.getByText("Thông tin tóm tắt").waitFor();
    await button("Quay lại đăng ký").click();
    await page.getByText("Thông tin tóm tắt").waitFor({ state: "hidden" });
    assert.equal(await name.inputValue(), "Đặng An");
  }

  session = "member";
  await page.evaluate(({ scope, path }) => sessionStorage.setItem(scope, JSON.stringify({
    label: "Tạo theo dõi giá", kind: "watch", key: "33333333-3333-4333-8333-333333333333",
    method: "POST", path, body: { threshold_price: "100000" }, attempted: true,
  })), { scope, path: tripPath + "/price-watches" });
  await page.goto(new URL("/trip/" + tripId + "/price-watch", app).href);
  await page.getByText("Chưa theo dõi chặng bay nào").waitFor();
  const create = button("Tạo theo dõi giá").first();
  const close = button("Đã đối chiếu, đóng yêu cầu");
  const review = button("Tải lại để đối chiếu");
  await review.waitFor();
  assert.equal(await create.isDisabled(), true);
  assert.equal(await close.count(), 0);
  const before = watchReads;
  await review.click();
  await close.click();
  assert.ok(watchReads > before);
  await review.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(key => sessionStorage.getItem(key), scope), null);
  assert.equal(await create.isEnabled(), true);

  await page.goto(new URL("/trip/" + tripId + "/fund", app).href);
  await page.getByText(/1 đã báo chuyển, chờ xác nhận/).waitFor();
  assert.equal(await button("Mời bạn đồng hành").count(), 0);
  await page.evaluate(() => document.fonts.ready);
  for (const text of ["Bạn cần đóng", "9.876.543.210 ₫", "9.007.199.254.740.993 ₫"]) {
    const label = page.getByText(text, { exact: true });
    await label.waitFor();
    assert.ok(await label.evaluate(el =>
      el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
      el.getBoundingClientRect().right <= window.innerWidth + 1
    ), "Clipped at 360px: " + text);
  }
  await page.goto(new URL("/invitation?code=K7PQ-4M2X", app).href);
  await button("Chấp nhận lời mời").waitFor();
  await button("Từ chối").click();
  await button("Chấp nhận lời mời").waitFor({ state: "hidden" });
  await button("Từ chối").waitFor({ state: "hidden" });
  assert.equal(declines, 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
