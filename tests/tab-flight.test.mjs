import assert from "node:assert/strict";
import test from "node:test";
import { flightMs, flightPose, FLIGHT_HEADROOM, LAND_Y, nearestTab, tabCentre } from "../src/features/shell/model/tab-flight.ts";

const WIDTH = 300;
const between = (from, to) => ({ fromX: tabCentre(from, WIDTH, 4), fromY: LAND_Y, toX: tabCentre(to, WIDTH, 4), toY: LAND_Y, flip: to < from ? -1 : 1 });

test("a finger picks the tab under it and never leaves the bar", () => {
  for (let i = 0; i < 4; i += 1) assert.equal(nearestTab(tabCentre(i, WIDTH, 4), WIDTH, 4), i);
  assert.equal(nearestTab(-50, WIDTH, 4), 0);
  assert.equal(nearestTab(900, WIDTH, 4), 3);
  assert.equal(nearestTab(20, 0, 4), 0);
});

test("a flight starts on one tab, lands on the other and stays inside its drawing area", () => {
  for (const width of [WIDTH, 700]) {
    const flight = { ...between(0, 3), toX: tabCentre(3, width, 4) };
    const start = flightPose(flight, 0);
    const end = flightPose(flight, 1);
    assert.deepEqual([start.x, start.y], [flight.fromX, LAND_Y]);
    assert.deepEqual([end.x, end.y], [flight.toX, LAND_Y]);
    for (let t = 0; t <= 1; t += 0.05) assert.ok(flightPose(flight, t).y - 19 > -FLIGHT_HEADROOM);
    assert.ok(flightMs(flight) <= 480);
  }
});

test("the plane climbs first and then descends, in either direction", () => {
  assert.ok(flightPose(between(0, 2), 0.1).angle < 0);
  assert.ok(flightPose(between(0, 2), 0.9).angle > 0);
  assert.ok(Math.abs(flightPose(between(2, 0), 0.1).angle) > 90);
});
