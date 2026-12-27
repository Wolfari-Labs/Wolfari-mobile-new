import assert from "node:assert/strict";
import test from "node:test";
import { flagPose, friendHop, landscapePose, letterPose, liftLeft, noteShown, RAISE_MS, strokePainted } from "../src/features/auth/letter-scene.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("the scene starts as the letter of the old page", () => {
  const letter = letterPose(0);
  near(letter.opacity, 1);
  near(letter.scale, 1);
  near(letter.y, 0);
  near(liftLeft(0), 1);
  near(flagPose(0).poleShown, 0);
  near(flagPose(0).clothShown, 0);
  near(noteShown(0), 0);
  near(strokePainted(0), 0);
});

test("the scene ends as the flag, at rest", () => {
  near(letterPose(RAISE_MS).opacity, 0);
  near(liftLeft(RAISE_MS), 0);
  const land = landscapePose(RAISE_MS);
  near(land.hills, 0);
  near(land.sun, 0);
  const flag = flagPose(RAISE_MS);
  near(flag.pole, 1);
  near(flag.cloth, 1);
  near(flag.wave, 0);
  for (const index of [0, 1, 2, 3]) near(friendHop(RAISE_MS, index), 0);
  near(noteShown(RAISE_MS), 1);
  near(strokePainted(RAISE_MS), 1);
});

test("the letter is gone before the flag is raised", () => {
  for (let ms = 0; ms <= RAISE_MS; ms += 10) if (flagPose(ms).clothShown) near(letterPose(ms).opacity, 0);
});
