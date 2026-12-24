import assert from "node:assert/strict";
import test from "node:test";
import { BAR_HEIGHT, heroPose, routePose } from "../src/features/home/hero-motion.ts";
import { END, readerPose, readerTrail } from "../src/features/notifications/read-all-flight.ts";
import { sideways, slotShift, targetAt } from "../src/features/trips/model/order-drag.ts";
import { keepSlotTimes, movedToDay } from "../src/features/trips/model/schedule-draft.ts";
import { riseShare } from "../src/shared/ui/arrival-motion.ts";

const tz = "Asia/Ho_Chi_Minh";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const at = (id, hour) => ({
  id, title: id, activity_type: "OTHER", scheduled_date: hour ? null : "2027-01-10",
  starts_at: hour ? `2027-01-10T${hour}:00:00.000Z` : null, ends_at: null,
});
const hour = (draft) => (draft?.kind === "timed" ? draft.starts_at.slice(11, 13) : draft?.kind);

test("the cover folds into the bar at its stop and never uncovers the next block early", () => {
  for (const scroll of [0, 68, 200, 432, 433, 900]) {
    const { inside, whole, p } = heroPose(scroll, 68, 440);
    const top = 68 - scroll + whole + inside;
    const bottom = 68 - scroll + whole + 440;
    near(top, Math.max(0, 68 - scroll));
    assert.ok(bottom >= BAR_HEIGHT - 1e-6);
    if (p < 1) near(whole, 0);
  }
  near(heroPose(-80, 68, 440).p, 0);
  near(routePose(0).x, 196);
  near(routePose(900).y, 40);
  assert.deepEqual([riseShare(0), riseShare(180)], [0, 1]);
});

test("times keep their places: activities trade them and keep their own length", () => {
  const day = [at("a", "00"), at("b", "02"), at("c", "05")];
  const length = (item) => ({ a: 30, b: 60, c: 90 })[item.id];
  const moved = keepSlotTimes(day, ["b", "c", "a"], "2027-01-10", length);
  assert.deepEqual(["a", "b", "c"].map((id) => hour(moved.get(id))), ["05", "00", "02"]);
  assert.equal(moved.get("c").ends_at, "2027-01-10T03:30:00.000Z");
  assert.equal(keepSlotTimes(day, ["a", "b", "c"], "2027-01-10", length).size, 0);
  // A place without a time gives none.
  const mixed = keepSlotTimes([at("a", "00"), at("x")], ["x", "a"], "2027-01-10", () => 45);
  assert.deepEqual([hour(mixed.get("x")), hour(mixed.get("a"))], ["00", "day"]);
  assert.equal(keepSlotTimes(day, ["c", "b", "a"], "unscheduled", length).size, 0);
});

test("another day keeps the time of day", () => {
  const draft = movedToDay(at("a", "02"), "2027-01-12", tz, 60);
  assert.deepEqual(draft, { kind: "timed", starts_at: "2027-01-12T02:00:00.000Z", ends_at: "2027-01-12T03:00:00.000Z" });
  assert.deepEqual(movedToDay(at("x"), "2027-01-12", tz, 60), { kind: "day", date: "2027-01-12" });
  assert.deepEqual(movedToDay(at("a", "02"), "unscheduled", tz, 60), { kind: "unscheduled" });
});

test("times follow the places of rows with different heights while one is held", () => {
  const heights = [50, 90, 60, 70];
  for (const [from, to] of [[0, 2], [3, 1], [1, 1], [2, 3]]) {
    const live = [0, 1, 2, 3].filter((row) => row !== from);
    live.splice(to, 0, from);
    for (let place = 0; place < 4; place += 1) {
      const sum = (rows) => rows.reduce((total, row) => total + heights[row], 0);
      assert.equal(slotShift(place, from, to, heights), sum(live.slice(0, place)) - sum([0, 1, 2, 3].slice(0, place)));
    }
  }
  assert.equal(slotShift(1, -1, 2, heights), 0);
  near(sideways(23.9999999), 9.6);
  near(sideways(-24), -9.6);
  const days = [{ day: "1", x: 20, y: 180, width: 64, height: 70 }, { day: "2", x: 92, y: 180, width: 64, height: 70 }];
  assert.equal(targetAt(days, 120, 200).day, "2");
  assert.equal(targetAt(days, 120, 300), undefined);
});

test("the reading plane goes down the whole list, stays on screen and then leaves", () => {
  const route = { top: 150, bottom: 640, width: 360 };
  let last = -Infinity;
  for (let t = 0; t <= 1; t += 0.02) {
    const { x, y } = readerPose(route, t);
    assert.ok(y >= last && x > 20 && x < 340);
    last = y;
  }
  near(readerPose(route, 1).y, 640);
  assert.ok(readerPose(route, END).x > 360);
  near(readerPose(route, END).trailOpacity, 0);
  assert.match(readerTrail(route, 0), /^M[\d.]+ 150$/);
});
