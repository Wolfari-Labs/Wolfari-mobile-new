import assert from "node:assert/strict";
import test from "node:test";
import { STEPS, barPose, dragStep, firstStroke, fundShare, INTRO_MS, labelPose, photoDrop, rowShown, settleStep, tipPose } from "../src/features/onboarding/intro-steps.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("a drag follows the finger inside the pages and resists beyond them", () => {
  assert.equal(dragStep(1.4), 1.4);
  assert.ok(dragStep(-0.5) > -0.5 && dragStep(-0.5) < 0);
  assert.ok(dragStep(2.5) < 2.5 && dragStep(2.5) > 2);
});

test("a released drag goes to the nearest page, a flick to the next one and never two", () => {
  assert.equal(settleStep(0.4, 0), 0);
  assert.equal(settleStep(0.6, 0), 1);
  assert.equal(settleStep(0.2, 2), 1);
  assert.equal(settleStep(0.8, -2), 0);
  assert.equal(settleStep(0.2, 50), 1);
  assert.equal(settleStep(STEPS - 1, 50), STEPS - 1);
  assert.equal(settleStep(0, -50), 0);
});

test("the first page is complete when its entrance ends", () => {
  for (const index of [0, 1]) {
    const end = photoDrop(INTRO_MS, index);
    near(end.opacity, 1);
    near(end.y, 0);
    near(end.scale, 1);
    near(end.angle, 0);
  }
  near(firstStroke(0), 0);
  near(firstStroke(INTRO_MS), 1);
});

test("each page is complete at rest and its neighbours are gone", () => {
  for (const index of [0, 1, 2]) near(rowShown(1, index), 1);
  near(rowShown(0, 0), 0);
  near(fundShare(2), 1);
  near(fundShare(1), 0);
  for (let p = 0; p < STEPS; p++)
    for (let index = 0; index < STEPS; index++) near(labelPose(p, index).opacity, p === index ? 1 : 0);
});

test("the bars fill in order and the plane is only seen between pages", () => {
  assert.deepEqual(barPose(1, 0), { fill: 1, past: 1 });
  assert.deepEqual(barPose(1, 1), { fill: 1, past: 0 });
  assert.deepEqual(barPose(1, 2), { fill: 0, past: 0 });
  for (const p of [0, 1, 2]) near(tipPose(p, 40, 8).opacity, 0);
  near(tipPose(0.5, 40, 8).x, 68);
  near(tipPose(0.5, 40, 8).opacity, 1);
});
