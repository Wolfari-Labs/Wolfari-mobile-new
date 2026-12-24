import assert from "node:assert/strict";
import test from "node:test";
import { PEEK, STACK_GAP, stackPlaces } from "../src/shared/ui/toast-stack.ts";

const card = (height) => ({ pill: false, height });
const pill = { pill: true, height: 46 };

test("older cards hide behind the newest one, whatever their own height", () => {
  const places = stackPlaces([card(70), card(120), card(60)], false);
  assert.deepEqual(places.map((place) => place.offset), [0, PEEK, 2 * PEEK]);
  assert.deepEqual(places.map((place) => place.height), [70, 70, 70]);
  assert.deepEqual(places.map((place) => place.depth), [0, 1, 2]);
});

test("the opened pile lists every toast without overlap", () => {
  const places = stackPlaces([card(70), card(120), card(60)], true);
  assert.deepEqual(places.map((place) => place.offset), [0, 70 + STACK_GAP, 190 + 2 * STACK_GAP]);
  assert.ok(places.every((place) => place.depth === 0 && place.opacity === 1 && place.scale === 1));
});

test("pills never cover a card and stay clear of the pile", () => {
  const below = stackPlaces([pill, card(70), card(70)], false);
  assert.deepEqual(below.map((place) => place.offset), [0, 46 + STACK_GAP, 46 + STACK_GAP + PEEK]);
  const above = stackPlaces([card(70), card(70), pill], false);
  assert.equal(above[2].offset, 70 + PEEK + STACK_GAP);
  assert.deepEqual(stackPlaces([], false), []);
});
