import assert from "node:assert/strict";
import test from "node:test";
import { bandShare, dragPos, fromIndex, monthIndex, pagePose, settlePage } from "../src/features/calendar/flip.ts";

test("months count across years", () => {
  assert.deepEqual(fromIndex(monthIndex(2026, 11) + 1), { year: 2027, month: 0 });
  assert.deepEqual(fromIndex(monthIndex(2027, 0) - 1), { year: 2026, month: 11 });
});

test("a page turns over its top and the next waits a little smaller", () => {
  const base = monthIndex(2026, 11);
  assert.deepEqual(pagePose(base, base), { angle: 0, scale: 1, opacity: 1, shade: 0, hidden: false });
  const half = pagePose(base + 0.5, base);
  assert.equal(half.angle, 56);
  assert.equal(pagePose(base + 1, base).hidden, true);
  assert.equal(pagePose(base, base + 1).scale, 0.97);
  assert.equal(pagePose(base, base - 1).hidden, true);
});

test("a drag turns at most one page, and a flick decides where it lands", () => {
  assert.ok(Math.abs(dragPos(10, 10, -100, 388) - 10.348) < 0.001);
  assert.ok(dragPos(10, 10, -2000, 388) < 12.5);
  assert.equal(settlePage(10.3, 10, 0), 10);
  assert.equal(settlePage(10.3, 10, 2), 11);
  assert.equal(settlePage(10.7, 10, -2), 10);
  assert.equal(settlePage(9.6, 10, 0), 10);
  assert.equal(settlePage(12.2, 10, 3), 11);
});

test("trip bands sweep row after row from the left", () => {
  assert.equal(bandShare(0, 0, 0), 0);
  assert.equal(bandShare(0.46, 0, 6), 1);
  assert.equal(bandShare(0.06 + 0.4 / 7, 0, 0), 1);
  assert.equal(bandShare(0.06 + 0.4 / 7, 0, 1), 0);
});
