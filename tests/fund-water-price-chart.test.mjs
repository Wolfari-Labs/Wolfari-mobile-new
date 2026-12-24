import assert from "node:assert/strict";
import test from "node:test";
import { pourWater, shareOf, stepWater, stillWater, surfaceY, wavePath } from "../src/features/finance/fund-water.ts";
import { isBelow, kLabel, limitAt, limitY, positionAt, priceOn, priceScale, priceY, ridePose, stepLimit } from "../src/features/price-watch/price-chart.ts";

const basin = { width: 350, height: 212, full: 8_000_000 };
const settle = (water, pull = 0, seconds = 8) => {
  for (let t = 0; t < seconds; t += 1 / 60) if (!stepWater(water, 1 / 60, basin, pull)) return true;
  return false;
};

test("the level follows the balance against the full mark", () => {
  assert.equal(shareOf(4_000_000, 8_000_000), 0.5);
  assert.equal(shareOf(9_000_000, 8_000_000), 1);
  assert.equal(shareOf(100, 0), 0);
  assert.ok(surfaceY(1, 212) < surfaceY(0, 212));
  assert.match(wavePath(stillWater(1, 2), basin, 0, 1), /^M0 212L0\.0 .*L350 212Z$/);
});

test("money in falls as coins, lands in full and then the water rests", () => {
  const water = stillWater(3_250_000, basin.full);
  pourWater(water, 4_450_000, basin.width);
  assert.equal(water.coins.length, 4);
  assert.equal(water.goal, 3_250_000);
  assert.ok(settle(water));
  assert.equal(water.goal, 4_450_000);
  assert.equal(water.shown, 4_450_000);
  assert.equal(water.coins.length, 0);
  assert.equal(water.share, shareOf(4_450_000, basin.full));
});

test("spending while coins still fall keeps the amounts right", () => {
  const water = stillWater(1_000_000, basin.full);
  pourWater(water, 2_000_000, basin.width);
  stepWater(water, 0.05, basin, 0);
  pourWater(water, 1_500_000, basin.width);
  assert.equal(water.goal, 1_500_000);
  assert.equal(water.drop, 0);
  assert.ok(settle(water));
  assert.equal(water.shown, 1_500_000);
});

test("a pull tilts the water and it sloshes back to rest", () => {
  const water = stillWater(4_000_000, basin.full);
  for (let i = 0; i < 30; i += 1) stepWater(water, 1 / 60, basin, 30);
  assert.ok(water.tilt > 5);
  assert.ok(settle(water));
  assert.equal(water.tilt, 0);
});

test("the price chart keeps the limit inside and rounds a dragged one", () => {
  const prices = [1_590_000, 1_640_000, 1_290_000];
  const scale = priceScale(prices, 1_200_000);
  assert.ok(scale.low < 1_200_000 && scale.high > 1_640_000);
  assert.ok(priceY(1_640_000, scale) < priceY(1_290_000, scale));
  const y = priceY(1_453_000, scale);
  assert.equal(limitAt(y, scale), 1_450_000);
  assert.ok(limitAt(-500, scale) <= scale.high);
  assert.equal(limitY(99_000_000, scale), 16);
  assert.equal(stepLimit(1_230_000, 1), 1_300_000);
  assert.equal(stepLimit(40_000, -1), 50_000);
  assert.equal(kLabel(1_550_000), "1.550k");
});

test("the plane rides the line through every price and the alert is strictly below", () => {
  const prices = [100, 140, 90, 120];
  prices.forEach((price, i) => assert.equal(priceOn(prices, i), price));
  assert.equal(positionAt(0, 4, 400), 0);
  assert.equal(positionAt(400, 4, 400), 3);
  const pose = ridePose(prices, 1.5, priceScale(prices, 80), 400);
  assert.equal(pose.x, 200);
  assert.ok(Number.isFinite(pose.angle));
  assert.equal(isBelow(100, 100), false);
  assert.equal(isBelow(99, 100), true);
  assert.equal(isBelow(99, 0), false);
});
