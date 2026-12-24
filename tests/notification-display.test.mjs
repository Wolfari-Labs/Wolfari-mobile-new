import assert from "node:assert/strict";
import test from "node:test";
import { notificationGroup, notificationLook, notificationTime } from "../src/features/notifications/notification-display.ts";

const now = new Date(2026, 11, 4, 15, 0); // Fri 4 Dec 2026, 15:00 local

test("notification groups by local day", () => {
  assert.equal(notificationGroup(new Date(2026, 11, 4, 8, 0).toISOString(), now), "Hôm nay");
  assert.equal(notificationGroup(new Date(2026, 11, 1, 8, 0).toISOString(), now), "Tuần này");
  assert.equal(notificationGroup(new Date(2026, 10, 20, 8, 0).toISOString(), now), "Trước đó");
  assert.equal(notificationGroup("not a date", now), "Trước đó");
});

test("notification time reads naturally", () => {
  assert.equal(notificationTime(new Date(2026, 11, 4, 14, 59, 40).toISOString(), now), "Vừa xong");
  assert.equal(notificationTime(new Date(2026, 11, 4, 14, 50).toISOString(), now), "10 phút trước");
  assert.equal(notificationTime(new Date(2026, 11, 4, 12, 0).toISOString(), now), "3 giờ trước");
  assert.equal(notificationTime(new Date(2026, 11, 3, 20, 0).toISOString(), now), "Hôm qua");
  assert.equal(notificationTime(new Date(2026, 10, 30, 9, 0).toISOString(), now), "Thứ Hai");
  assert.equal(notificationTime(new Date(2026, 10, 20, 9, 0).toISOString(), now), "20/11/2026");
});

test("notification look follows the type", () => {
  assert.equal(notificationLook("TRIP_INVITATION").icon, "invitation");
  assert.equal(notificationLook("PACKING_ASSIGNED").icon, "packing");
  assert.equal(notificationLook("PRICE_DROP").icon, "price");
  assert.equal(notificationLook("CONTRIBUTION_RECEIVED").icon, "fund");
  assert.equal(notificationLook("CLOSURE_CONFIRMED").icon, "closure");
  assert.equal(notificationLook("SOMETHING_ELSE").icon, "bell");
});
