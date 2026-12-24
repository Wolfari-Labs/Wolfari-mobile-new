import assert from "node:assert/strict";
import test from "node:test";
import { CLOUDS, PLUS, cloudPlane, cloudPose, coverRadius, hazeOpacity, photoBox, plusPose } from "../src/features/shell/model/page-flight.ts";

const from = { x: 345, y: 793 };
const to = { x: 42, y: 68 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("the plus leaves the round button and lands on the close button as a cross", () => {
  const start = plusPose(0, from, to);
  near(start.x, from.x);
  near(start.y, from.y);
  const end = plusPose(PLUS.hold, from, to);
  near(end.x, to.x);
  near(end.y, to.y);
  near(end.angle % 90, 45);
  near(end.trailOpacity, 0);
});

test("the old page is covered before the route changes", () => {
  near(plusPose(PLUS.go, from, to).green, 1);
  near(plusPose(PLUS.hold, from, to).page, 1);
  for (const p of [CLOUDS.go, CLOUDS.backHold, CLOUDS.hold]) near(hazeOpacity(p), 1);
  assert.ok(coverRadius(from, 390, 844) >= Math.hypot(345, 793));
});

test("the photo starts on its card and fills the window", () => {
  const card = { x: 20, y: 218, width: 350, height: 150 };
  assert.deepEqual(photoBox(0, card, 20, 390, 844), { left: 20, top: 218, width: 350, height: 150, borderRadius: 20 });
  assert.deepEqual(photoBox(0.5, card, 20, 390, 844), { left: 0, top: 0, width: 390, height: 844, borderRadius: 0 });
});

test("clouds start and end outside, and the plane never jumps", () => {
  for (let i = 0; i < 6; i += 1) {
    assert.ok(Math.abs(cloudPose(0, i).x) >= 440);
    assert.ok(Math.abs(cloudPose(1, i).x) >= 500);
    near(cloudPose(CLOUDS.hold, i).x, 0);
  }
  for (const y of [300, 800]) {
    let last = cloudPlane(0, { x: 343, y }, 390, 844);
    near(last.y, y);
    for (let p = 0.01; p <= 1; p += 0.01) {
      const now = cloudPlane(p, { x: 343, y }, 390, 844);
      assert.ok(Math.hypot(now.x - last.x, now.y - last.y) < 45);
      last = now;
    }
  }
});
