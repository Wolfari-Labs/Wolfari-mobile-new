import assert from "node:assert/strict";
import test from "node:test";
import { dragSheet, sheetCloses, sheetLeaveMs } from "../src/shared/ui/sheet-motion.ts";

test("the sheet follows the finger down and barely gives upwards", () => {
  assert.equal(dragSheet(1, 100, 400), 0.75);
  assert.ok(Math.abs(dragSheet(1, -100, 400) - 1.0375) < 1e-9);
});

test("a flick or a long drag closes it; a short one, or a finger going back up, does not", () => {
  assert.equal(sheetCloses(0.95, 900), true);
  assert.equal(sheetCloses(0.5, 0), true);
  assert.equal(sheetCloses(0.8, 100), false);
  assert.equal(sheetCloses(0.5, -500), false);
});

test("it leaves at the speed of the finger, within limits", () => {
  assert.equal(sheetLeaveMs(1, 0, 400), 200);
  assert.equal(sheetLeaveMs(0.75, 2000, 400), 150);
  assert.equal(sheetLeaveMs(0.1, 5000, 400), 110);
});
