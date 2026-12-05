import assert from "node:assert/strict";
import test from "node:test";

import { dayHours, dayTitle, hoursLabel, timeConflicts, weekdayShort } from "../src/features/trips/model/day-plan.ts";

const tz = "Asia/Ho_Chi_Minh";
const at = (time) => `2026-12-13T${time}:00+07:00`;
const item = (id, title, start, end) => ({ id, title, starts_at: start && at(start), ends_at: end && at(end) });

test("weekday labels follow the Vietnamese week", () => {
  assert.equal(weekdayShort("2026-12-13"), "CN");
  assert.equal(weekdayShort("2026-12-12"), "T7");
  assert.equal(dayTitle("2026-12-13"), "Chủ Nhật, 13 tháng 12");
  assert.equal(dayTitle("2026-12-14"), "Thứ Hai, 14 tháng 12");
});

test("overlapping timed activities name each other", () => {
  const conflicts = timeConflicts(
    [item("a", "Rừng dừa", "09:00", "11:30"), item("b", "Lớp đèn lồng", "09:30", "11:00"), item("c", "Cao lầu", "12:30", "13:30"), item("d", "Chợ", null, null)],
    tz,
  );
  assert.equal(conflicts.get("a"), "Trùng giờ với “Lớp đèn lồng” (09:30 – 11:00)");
  assert.equal(conflicts.get("b"), "Trùng giờ với “Rừng dừa” (09:00 – 11:30)");
  assert.equal(conflicts.has("c"), false);
  assert.equal(conflicts.has("d"), false);
});

test("back-to-back activities do not clash", () => {
  assert.equal(timeConflicts([item("a", "A", "09:00", "10:00"), item("b", "B", "10:00", "11:00")], tz).size, 0);
});

test("day length runs from the first start to the last end", () => {
  assert.equal(dayHours([item("a", "A", "07:00", "08:00"), item("b", "B", "18:00", "18:30")]), 11.5);
  assert.equal(dayHours([item("a", "A", null, null)]), 0);
  assert.equal(hoursLabel(11.5), "11,5 giờ");
  assert.equal(hoursLabel(12), "12 giờ");
});
