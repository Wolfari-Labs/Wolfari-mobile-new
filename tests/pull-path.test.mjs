import assert from "node:assert/strict";
import test from "node:test";
import { PULL_ENOUGH, pulledShare, pulledTo, pullPlane, pullTrail } from "../src/features/shell/model/pull-path.ts";

test("the plane crosses the page from side to side, at an even pace", () => {
  assert.ok(pullPlane(0, 390).x < 0 && pullPlane(1, 390).x > 390);
  let low = Infinity, high = 0;
  for (let step = 0; step < 100; step += 1) {
    const a = pullPlane(step / 100, 390), b = pullPlane((step + 1) / 100, 390);
    const way = Math.hypot(b.x - a.x, b.y - a.y);
    low = Math.min(low, way);
    high = Math.max(high, way);
  }
  assert.ok(high / low < 1.25, `${low} to ${high}`);
  assert.ok(pullPlane(1, 780).x > 780);
});

test("the loop is done when the finger has come far enough, and the page never runs away", () => {
  assert.equal(pulledShare(-20), 0);
  assert.equal(pulledShare(PULL_ENOUGH), pulledShare(900));
  // Past the loop the plane points forward again.
  assert.ok(Math.abs(pullPlane(pulledShare(PULL_ENOUGH), 390).angle) < 50);
  assert.ok(pulledTo(5000) <= 150 && pulledTo(60) < 60);
});

test("the trail starts at its tail and ends at the plane", () => {
  const numbers = pullTrail(0.2, 0.5, 390).match(/-?[\d.]+/g).map(Number);
  const tail = pullPlane(0.2, 390), head = pullPlane(0.5, 390);
  assert.ok(Math.abs(numbers[0] - tail.x) < 0.1 && Math.abs(numbers.at(-1) - head.y) < 0.1);
  assert.ok(!pullTrail(1, 1, 390).includes("NaN") && !pullTrail(0, 0, 390).includes("NaN"));
});
