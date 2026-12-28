import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

// Exercise the Expo export, with a local fixture for the one-item-per-carrier API.
const app = new URL(process.env.WOLFARI_PREVIEW_URL);
assert.equal(app.hostname, "127.0.0.1");
const tripId = "11111111-1111-4111-8111-111111111111";
const base = "/trips/" + tripId;
const members = ["Minh Anh", "Bảo An", "Tú Linh", "Minh Quân"].map((display_name, index) => ({
  trip_id: tripId, id: "member-" + index, user_id: "user-" + index, display_name, left_at: null,
}));
const item = {
  name: "Áo khoác mỏng", quantity: "1.00", unit: "cái", category: "Quần áo", due_at: null,
  note: null, status: "TODO", can_change_completion: true,
};
const items = [
  { ...item, id: "coat", assigned_member_id: null },
  { ...item, id: "top", name: "Áo thun", quantity: "3", assigned_member_id: null, status: "COMPLETED" },
  { ...item, id: "hat", name: "Mũ chống nắng", assigned_member_id: members[0].id },
];
let version = 1;
let canEdit = true;
const errors = [];
const writes = [];
const avatarReads = [];
const browser = await chromium.launch({ channel: process.env.WOLFARI_BROWSER_CHANNEL });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  const button = name => page.getByRole("button", { name, exact: true });
  const tab = name => page.getByRole("tab", { name, exact: true });
  const check = name => page.getByRole("checkbox", { name, exact: true });
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === app.origin) return route.continue();
    if (url.origin !== "https://ci.invalid") return route.abort();
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const headers = { "Access-Control-Allow-Origin": app.origin, "Access-Control-Allow-Credentials": "true" };
    const ok = data => route.fulfill({ headers, json: { data, meta: {} } });
    if (path === "/auth/csrf") return ok({ csrf_token: "fixture" });
    if (path === "/auth/refresh") return ok({
      access_token: "fixture", token_type: "Bearer", expires_in: 900,
      profile: { id: members[0].user_id, full_name: members[0].display_name, email: "test@example.test" },
    });
    if (path === base) return ok({
      id: tripId, name: "Đà Nẵng – Hội An", start_at: "2027-02-01T00:00:00Z", end_at: "2027-02-03T00:00:00Z",
      timezone: "Asia/Ho_Chi_Minh", lifecycle: "UPCOMING", current_membership: members[0], permissions: { can_read: true },
    });
    if (path === base + "/members") return ok({ items: members, next_cursor: null });
    if (path.endsWith("/avatar")) {
      avatarReads.push(path);
      if (path.endsWith("/member-2/avatar")) return route.fulfill({
        headers, contentType: "image/webp", body: readFileSync(new URL("../../assets/photos/saigon.webp", import.meta.url)),
      });
      return route.fulfill({ headers, status: 404, json: { error: { code: "RESOURCE_NOT_FOUND" } } });
    }
    if (path === base + "/plan") return ok({
      plan_version: version, packing_items: items, activities: [], permissions: { can_read: true, can_edit: canEdit, can_complete: true },
    });
    if (request.method() === "PATCH" && path.startsWith(base + "/packing-items/")) {
      const body = request.postDataJSON();
      writes.push({ path, body });
      version++;
      if (path.endsWith("/coat")) {
        items[0].assigned_member_id = body.assigned_member_id;
        for (const id of body.additional_member_ids ?? []) {
          items.push({ ...item, id: "coat-" + id, assigned_member_id: id, can_change_completion: false });
        }
      } else if (path.endsWith("/coat/completion")) items[0].status = body.status;
      return ok({ ...items[0], plan_version: version });
    }
    return ok({ items: [], next_cursor: null });
  });

  await page.goto(new URL("/trip/" + tripId + "/packing", app).href);
  await button("Sửa Áo khoác mỏng").click();
  await button("Tôi").click();
  await button("Bảo An").click();
  await button("Lưu thay đổi").click();
  const mine = button("Sửa Áo khoác mỏng · Bạn");
  const other = button("Sửa Áo khoác mỏng · Bảo An");
  await other.waitFor();
  assert.equal(writes[0].body.assigned_member_id, members[0].id);
  assert.deepEqual(writes[0].body.additional_member_ids, [members[1].id]);
  assert.equal(await page.getByText(item.name, { exact: true }).count(), 1);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const [a, b] = await Promise.all([mine.boundingBox(), other.boundingBox()]);
    assert.equal(a.y, b.y);
    assert.ok(a.width >= 44 && a.x + a.width <= b.x && b.x + b.width <= width);
    await page.screenshot({ path: `.cache/ui/packing-${width}.png` });
  }
  assert.equal(await check("Đánh dấu đã xếp Áo khoác mỏng · Bảo An").isDisabled(), true);
  await check("Đánh dấu đã xếp Áo khoác mỏng · Bạn").click();
  await check("Bỏ đánh dấu Áo khoác mỏng · Bạn").waitFor();
  await page.getByLabel("Đã xếp 2 trên 4 món", { exact: true }).waitFor();
  await other.click();
  assert.equal(writes[1].path, base + "/packing-items/coat/completion");
  assert.equal(writes[1].body.expected_plan_version, 2);
  await button("Bảo An").waitFor();
  assert.equal(await button("Tôi").count(), 0);
  await button("Đóng").last().click();
  await button("Lưu thay đổi").waitFor({ state: "hidden" });
  await tab("Của tôi").click();
  await check("Bỏ đánh dấu Áo khoác mỏng").waitFor();
  assert.equal(await other.count(), 0);
  await tab("Chưa xếp").click();
  await check("Đánh dấu đã xếp Áo khoác mỏng").waitFor();
  assert.equal(await check("Đánh dấu đã xếp Áo khoác mỏng").isDisabled(), true);
  await tab("Đã xếp").click();
  await check("Bỏ đánh dấu Áo khoác mỏng").waitFor();
  assert.equal(writes.length, 2);
  for (const member of members.slice(2)) {
    member.avatar_version = 1;
    items.push({ ...item, id: "coat-" + member.id, assigned_member_id: member.id });
  }
  await page.setViewportSize({ width: 320, height: 780 });
  await page.reload();
  const last = button("Sửa Áo khoác mỏng · Minh Quân");
  await last.waitFor();
  await button("Sửa Áo khoác mỏng · Tú Linh").locator('img[src^="data:image/webp"]').waitFor({ state: "attached" });
  await last.scrollIntoViewIfNeeded();
  assert.equal((await last.boundingBox()).y, (await mine.boundingBox()).y);
  assert.ok((await last.boundingBox()).x + 44 <= 320);
  assert.equal(await last.getByText("MQ", { exact: true }).count(), 1);
  assert.deepEqual(avatarReads.sort(), [base + "/members/member-2/avatar", base + "/members/member-3/avatar"]);
  await last.click();
  await button("Minh Quân").waitFor();
  assert.equal(await button("Tôi").count(), 0);
  canEdit = false;
  await page.reload();
  await check("Bỏ đánh dấu Áo khoác mỏng · Bạn").waitFor();
  assert.equal(await other.count(), 0);
  assert.equal(await check("Đánh dấu đã xếp Áo khoác mỏng · Bảo An").isDisabled(), true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
