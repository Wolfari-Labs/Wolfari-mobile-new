import assert from "node:assert/strict";
import test from "node:test";
import { nextNote } from "../src/features/trips/model/next-up.ts";

const trip = {
  id: "t", name: "Noel", start_at: "2026-12-23T17:00:00Z", end_at: "2026-12-26T17:00:00Z",
  timezone: "Asia/Ho_Chi_Minh", lifecycle: "ONGOING", current_membership: { role: "OWNER" },
};
const item = (id, more) => ({ id, title: id, position: 0, status: "TODO", starts_at: null, ends_at: null, scheduled_date: null, selected_location_id: null, ...more });
const plan = (activities, more = {}) => ({
  activities, packing_items: [], permissions: { can_edit: true },
  selected_locations: [{ id: "p", name: "Hồ Xuân Hương", latitude: "11.9", longitude: "108.4" }], ...more,
});
const now = new Date("2026-12-25T02:00:00Z"); // 09:00, day 2

test("during a trip the card tells what comes next and can lead there", () => {
  const cafe = item("Cà phê", { starts_at: "2026-12-25T03:00:00Z", ends_at: "2026-12-25T04:00:00Z", selected_location_id: "p" });
  const past = item("Ăn sáng", { starts_at: "2026-12-25T00:00:00Z", ends_at: "2026-12-25T01:00:00Z" });
  const note = nextNote(trip, plan([past, cafe]), now);
  assert.deepEqual([note.when, note.title, note.note, note.action.kind], ["Tiếp theo, 10:00", "Cà phê", "Hồ Xuân Hương", "directions"]);
  assert.equal(nextNote(trip, plan([cafe]), new Date("2026-12-25T03:30:00Z")).when, "Đang diễn ra, đến 11:00");
  assert.equal(nextNote(trip, plan([item("a", { scheduled_date: "2026-12-26" })]), now).when, "Ngày mai");
  assert.equal(nextNote(trip, plan([past]), now).title, "Không còn hoạt động nào");
});

test("before a trip: its first activity, the packing, or a plan to start", () => {
  const next = { ...trip, lifecycle: "UPCOMING" };
  const early = new Date("2026-12-01T02:00:00Z");
  const first = item("Bay", { starts_at: "2026-12-24T02:30:00Z", selected_location_id: "p" });
  const packed = [{ status: "COMPLETED" }, { status: "TODO" }];
  const note = nextNote(next, plan([first], { packing_items: packed }), early);
  assert.deepEqual([note.when, note.note, note.action.kind], ["Ngày đầu, 09:30", "Hành lý đã xếp 1/2 món", "itinerary"]);
  assert.equal(nextNote(next, plan([]), early).action.kind, "add");
  assert.equal(nextNote(next, plan([], { permissions: { can_edit: false } }), early).action.kind, "itinerary");
  assert.equal(nextNote(next, plan([item("a"), item("b")]), early).title, "2 hoạt động đang chờ");
});
