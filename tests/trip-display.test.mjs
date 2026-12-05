import assert from "node:assert/strict";
import test from "node:test";
import {
  budgetTotal,
  countdown,
  countdownLabel,
  coverPhoto,
  currentTrip,
  moneyShort,
  shortRange,
  ticketDates,
  tripSpan,
} from "../src/features/trips/model/trip-display.ts";

const tz = "Asia/Ho_Chi_Minh";
// 12–15/12 local: half-open end at 16/12 00:00 local.
const hoian = { id: "a", name: "Hội An – Đà Nẵng", description: null, start_at: "2026-12-11T17:00:00Z", end_at: "2026-12-15T17:00:00Z", timezone: tz, lifecycle: "UPCOMING" };

test("trip span and short ranges use the trip's local days", () => {
  assert.deepEqual(tripSpan(hoian), { first: "2026-12-12", last: "2026-12-15", days: 4 });
  assert.equal(shortRange(hoian), "12 – 15/12");
  assert.deepEqual(ticketDates(hoian), { range: "12 → 15", month: "Tháng 12, 2026" });
  const across = { ...hoian, start_at: "2027-01-29T17:00:00Z", end_at: "2027-02-03T17:00:00Z" };
  assert.equal(shortRange(across), "30/1 – 3/2");
});

test("countdown counts local days before and during a trip", () => {
  assert.deepEqual(countdown(hoian, new Date("2026-12-03T02:00:00Z")), { kind: "upcoming", days: 9 });
  assert.equal(countdownLabel(countdown(hoian, new Date("2026-12-03T02:00:00Z"))), "Còn 9 ngày");
  assert.equal(countdownLabel(countdown(hoian, new Date("2026-12-11T02:00:00Z"))), "Khởi hành ngày mai");
  // 18:00Z on 11/12 is already 12/12 in Vietnam.
  assert.equal(countdownLabel(countdown(hoian, new Date("2026-12-11T18:00:00Z"))), "Khởi hành hôm nay");
  const live = { ...hoian, lifecycle: "ONGOING" };
  assert.deepEqual(countdown(live, new Date("2026-12-13T05:00:00Z")), { kind: "ongoing", day: 2, total: 4 });
  assert.equal(countdownLabel(countdown({ ...hoian, lifecycle: "COMPLETED" })), undefined);
});

test("compact VND amounts and budget totals", () => {
  assert.equal(moneyShort("9600000"), "9,6 tr");
  assert.equal(moneyShort(18_000_000), "18 tr");
  assert.equal(moneyShort(950_000), "950 k");
  assert.equal(moneyShort(1_200_000_000), "1,2 tỷ");
  assert.equal(budgetTotal([{ budget_amount: "1000" }, { budget_amount: null }, {}]), 1000);
  assert.equal(budgetTotal([{ budget_amount: null }]), undefined);
});

test("cover photo matches the destination, else a stable fallback", () => {
  assert.equal(coverPhoto({ id: "x", name: "Cuối tuần ở Đà Lạt", description: null }), "dalat");
  assert.equal(coverPhoto({ id: "x", name: "Chuyến công ty", description: "Điểm đến: Vịnh Hạ Long" }), "halong");
  const pick = coverPhoto({ id: "abc", name: "Đi chơi", description: null });
  assert.equal(coverPhoto({ id: "abc", name: "Đi chơi", description: null }), pick);
});

test("current trip prefers one under way, then the earliest upcoming", () => {
  const trips = [
    { id: "2", lifecycle: "UPCOMING", start_at: "2027-01-01T00:00:00Z" },
    { id: "1", lifecycle: "UPCOMING", start_at: "2026-12-20T00:00:00Z" },
    { id: "3", lifecycle: "COMPLETED", start_at: "2026-01-01T00:00:00Z" },
  ];
  assert.equal(currentTrip(trips)?.id, "1");
  assert.equal(currentTrip([...trips, { id: "4", lifecycle: "ONGOING", start_at: "2026-12-01T00:00:00Z" }])?.id, "4");
  assert.equal(currentTrip([trips[2]]), undefined);
});
