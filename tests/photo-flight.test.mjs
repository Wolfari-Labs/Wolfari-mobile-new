import assert from "node:assert/strict";
import test from "node:test";
import { HEAD, letsGo, listScale, pageFade, photoPose, THUMB_RADIUS } from "../src/features/trips/model/photo-flight.ts";

const row = { x: 31, y: 604, width: 56, height: 56 };
const WIDTH = 390;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("the photo starts exactly on its row and fills the header", () => {
  assert.deepEqual(photoPose(0, row, WIDTH, 0, 0, 0), { left: 31, top: 604, width: 56, height: 56, borderRadius: THUMB_RADIUS });
  assert.deepEqual(photoPose(1, row, WIDTH, 0, 0, 0), { left: 0, top: 0, width: WIDTH, height: HEAD, borderRadius: 0 });
});

test("it finds its row again when the page was scrolled, and does not shrink past it", () => {
  near(photoPose(0, row, WIDTH, 0, 0, 120).top - 120, row.y);
  assert.deepEqual(photoPose(-0.02, row, WIDTH, 0, 0, 0), photoPose(0, row, WIDTH, 0, 0, 0));
});

test("a pull shrinks the photo a little and uncovers the list", () => {
  const pulled = photoPose(1, row, WIDTH, 0, 200, 0);
  assert.ok(pulled.width < WIDTH && pulled.width > WIDTH * 0.6);
  near(pulled.left + pulled.width / 2, WIDTH / 2);
  assert.ok(photoPose(1, row, WIDTH, 0, 5000, 0).width >= WIDTH * 0.68 - 1e-6);
  assert.ok(pageFade(1, 200).page < pageFade(1, 0).page);
  near(pageFade(1, 200).content, 0);
  assert.ok(listScale(1, 200) > listScale(1, 0));
});

test("a pull upwards moves nothing", () => {
  near(pageFade(1, -80).page, 1);
  assert.deepEqual(photoPose(1, row, WIDTH, 0, 0, 0).width, photoPose(1, row, WIDTH, 0, -80, 0).width);
});

test("texts and shade are away while the photo is on its row", () => {
  assert.deepEqual(pageFade(0, 0), { page: 0, shade: 0, content: 0 });
  assert.deepEqual(pageFade(1, 0), { page: 1, shade: 1, content: 1 });
  near(listScale(0, 0), 1);
});

test("a long pull or a flick goes back, a gentle one does not", () => {
  assert.equal(letsGo(140, 0), true);
  assert.equal(letsGo(40, 900), true);
  assert.equal(letsGo(60, 100), false);
  assert.equal(letsGo(0, 900), false);
});
