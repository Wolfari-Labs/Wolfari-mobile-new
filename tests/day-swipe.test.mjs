import assert from "node:assert/strict";
import test from "node:test";
import { dayAt, dayPill, daysInView, dragDay, goToDay, rowTrail, settleDay } from "../src/features/trips/model/day-swipe.ts";

const order = ["d1", "d2", "d3", "d4", "loose"];
const start = { day: "d2", slot: 0, trail: [] };

test("neighbours lie beside the chosen day and the ends have only one", () => {
  assert.deepEqual(daysInView(start, order, false), [{ day: "d2", slot: 0 }]);
  assert.deepEqual(daysInView(start, order, true).map((place) => [place.day, place.slot]), [["d2", 0], ["d1", -1], ["d3", 1]]);
  assert.deepEqual(daysInView({ day: "loose", slot: 7, trail: [] }, order, true).map((place) => place.day), ["loose", "d4"]);
});

test("a day further away comes in right beside the one it replaces", () => {
  const far = goToDay(start, order, "loose");
  assert.deepEqual([far.slot, dayAt(far, order, 0), dayAt(far, order, 1)], [1, "d2", "loose"]);
  // Changing back before it has settled returns to the same card in the same slot.
  const back = goToDay(far, order, "d2");
  assert.deepEqual([back.day, back.slot, back.trail], ["d2", 0, [{ day: "loose", slot: 1 }]]);
  // Two quick taps: every slot and every day appears once.
  const next = goToDay(far, order, "d1");
  assert.deepEqual([next.slot, next.trail], [0, [{ day: "loose", slot: 1 }]]);
});

test("a drag turns one day at most and gives a little at the ends", () => {
  assert.equal(dragDay(0, -100, 400, -1, 1), 0.25);
  assert.ok(dragDay(0, 400, 400, 0, 1) > -0.25);
  assert.equal(settleDay(0.2, 0, 0, -1, 1), 0);
  assert.equal(settleDay(0.4, 0, 0, -1, 1), 1);
  assert.equal(settleDay(0.1, 0, -800, -1, 1), 1);
  assert.equal(settleDay(0.6, 0, 800, -1, 1), 0);
  assert.equal(settleDay(0.2, 0, -800, -1, 0), 0);
});

test("the pill stretches between two chips and is whole on each of them", () => {
  const rest = dayPill(0, { slot: 0, chip: 1 }, [], 4);
  assert.deepEqual(rest, { left: 1, right: 2 });
  const half = dayPill(0.5, { slot: 0, chip: 1 }, [], 4);
  assert.ok(half.left > 1 && half.left < 1.5 && half.right > 2.5);
  // The same place whether the first or the second day is the chosen one.
  assert.deepEqual(half, dayPill(0.5, { slot: 1, chip: 2 }, [], 4));
  const far = dayPill(0.5, { slot: 1, chip: 4 }, [{ slot: 0, chip: 1 }], 4);
  assert.ok(far.right > 3 && far.right <= 5);
  const back = dayPill(-0.5, { slot: 0, chip: 0 }, [], 4);
  assert.ok(back.left >= 0 && back.right <= 1);
});

test("lower rows trail further and all are in place at the end", () => {
  assert.ok(rowTrail(0.5, 1, 3) > rowTrail(0.5, 1, 1));
  assert.equal(rowTrail(1, 1, 3), 0);
  assert.ok(rowTrail(-0.5, -1, 2) < 0);
});
