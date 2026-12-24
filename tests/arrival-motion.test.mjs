import assert from "node:assert/strict";
import test from "node:test";
import { ARRIVAL_MS, arrivalDirection, arrivalOffset } from "../src/shared/ui/arrival-motion.ts";

test("every block starts outside and is in place when the arrival ends", () => {
  for (const y of [-40, 0, 300, 900, 5000]) {
    assert.equal(arrivalOffset(0, y), 1);
    assert.ok(Math.abs(arrivalOffset(1, y)) < 1e-9);
  }
  assert.ok(ARRIVAL_MS <= 600);
});

test("blocks follow one another from top to bottom", () => {
  const at = [0, 120, 240, 360].map((y) => arrivalOffset(0.35, y));
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i] > at[i - 1]);
});

test("the page comes from the side of its tab, and not at all without a tab change", () => {
  assert.equal(arrivalDirection(0, 2), 1);
  assert.equal(arrivalDirection(3, 1), -1);
  assert.equal(arrivalDirection(1, 1), 0);
  assert.equal(arrivalDirection(undefined, 1), 0);
});
