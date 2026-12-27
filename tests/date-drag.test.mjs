import assert from "node:assert/strict";
import test from "node:test";
import { monthGrid } from "../src/features/calendar/model.ts";
import { dateUnder, dayIdeas, dragDays, NO_DAYS, rangeLabel, rangeWords, touchDay, weekBand } from "../src/features/trips/model/date-drag.ts";

test("two taps choose a trip, across months too; the next touch starts over", () => {
  const one = touchDay(NO_DAYS, "2027-01-30");
  assert.deepEqual(one, { first: "2027-01-30", last: "2027-01-30", done: false });
  const both = touchDay(one, "2027-02-03");
  assert.deepEqual(both, { first: "2027-01-30", last: "2027-02-03", done: true });
  assert.equal(touchDay(both, "2027-02-10").first, "2027-02-10");
  // An earlier day is a new start, not a way back.
  assert.equal(touchDay(one, "2027-01-12").last, "2027-01-12");
});

test("a drag works both ways and says how long the trip is", () => {
  const range = dragDays("2027-02-18", "2027-02-10");
  assert.deepEqual([range.first, range.last], ["2027-02-10", "2027-02-18"]);
  const words = rangeWords(range);
  assert.deepEqual([words.title, words.detail, words.action], ["9 ngày 8 đêm", "Thứ Tư 10/2 đến Thứ Năm 18/2", "Chọn 9 ngày này"]);
  assert.equal(rangeWords(NO_DAYS).title, "Đi ngày nào?");
  assert.equal(rangeWords(touchDay(NO_DAYS, "2027-02-10")).title, "Về ngày nào?");
});

test("the finger finds its date and nothing outside the month", () => {
  // February 2027 starts on a Monday and has 28 days.
  assert.equal(dateUnder(10, 10, 350, 46, 0, 28), 1);
  assert.equal(dateUnder(349, 3 * 46 + 5, 350, 46, 0, 28), 28);
  assert.equal(dateUnder(10, 4 * 46 + 5, 350, 46, 0, 28), 0);
  assert.equal(dateUnder(10, 10, 350, 46, 4, 31), 0);
  assert.equal(dateUnder(-40, 60, 350, 46, 0, 28), 8);
});

test("the band of a week is round only where the trip starts or ends", () => {
  const weeks = monthGrid(2027, 1);
  const range = { first: "2027-02-10", last: "2027-02-18", done: true };
  assert.equal(weekBand(weeks[0], range), undefined);
  assert.deepEqual(weekBand(weeks[1], range), { from: 2, to: 6, opens: true, closes: false });
  assert.deepEqual(weekBand(weeks[2], range), { from: 0, to: 3, opens: false, closes: true });
});

test("ideas start with the next weekend, then the holidays ahead", () => {
  const ideas = dayIdeas("2026-12-25");
  assert.deepEqual(ideas[0], { label: "Cuối tuần tới", first: "2026-12-26", last: "2026-12-27" });
  assert.deepEqual(ideas.slice(1).map((idea) => idea.label), ["Tết Dương lịch", "Tết Nguyên đán", "Giỗ Tổ Hùng Vương"]);
  // On a Sunday the weekend is over.
  assert.equal(dayIdeas("2026-12-27")[0].first, "2027-01-02");
});

test("the form tells the dates in a few words", () => {
  assert.equal(rangeLabel("2027-02-10", "2027-02-18", "2027-01-05"), "10/2 đến 18/2, 9 ngày");
  assert.equal(rangeLabel("2027-02-10", "2027-02-18", "2026-12-25"), "10/2 đến 18/2/2027, 9 ngày");
  assert.equal(rangeLabel("2026-12-30", "2027-01-02", "2026-12-25"), "30/12/2026 đến 2/1/2027, 4 ngày");
  assert.equal(rangeLabel("2027-02-10", "2027-02-10", "2027-01-05"), "10/2, đi trong ngày");
});
