import assert from "node:assert/strict";
import test from "node:test";
import { createTripsApi } from "../src/features/trips/api/trips.api.ts";
import { changesPlan, defaultHours, reasonLabel, visitChoices, visitError, visitNotes, visitRequest, visitRows } from "../src/features/trips/model/visit-order.ts";
import { ApiError } from "../src/shared/api/api-client.ts";

const zone = "Asia/Ho_Chi_Minh";
const trip = { start_at: "2027-06-10T03:00:00Z", end_at: "2027-06-12T17:00:00Z", timezone: zone };
const item = (id, position, extra) => ({ id, title: id, position, status: "TODO", starts_at: null, ends_at: null, scheduled_date: null, ...extra });
const plan = {
  plan_version: 4,
  activities: [
    item("timed", 1, { starts_at: "2027-06-11T15:00:00Z", ends_at: "2027-06-11T16:00:00Z" }),
    item("day", 0, { scheduled_date: "2027-06-11" }),
    item("done", 2, { scheduled_date: "2027-06-11", status: "COMPLETED" }),
    item("loose", 3),
  ],
};
const form = { day: "2027-06-11", from: "08:00", to: "00:00", mode: "WALKING", applyMode: "ORDER_AND_TIME", retime: false, picked: ["day", "timed", "loose", "done"], minutes: { day: "45", timed: "30" } };

test("choices leave finished activities out; hours cover set times and stay in the trip", () => {
  const { today, loose } = visitChoices(plan, "2027-06-11", zone);
  assert.deepEqual([today.map((x) => x.id), loose.map((x) => x.id)], [["day", "timed"], ["loose"]]);
  assert.deepEqual(defaultHours(plan, "2027-06-11", trip), { from: "08:00", to: "23:00" });
  assert.deepEqual(defaultHours(plan, "2027-06-10", trip), { from: "10:00", to: "21:00" });
});

test("the request keeps set times fixed unless allowed, and midnight closes the day", () => {
  const { request } = visitRequest(form, plan, trip);
  assert.deepEqual(request, {
    expected_plan_version: 4, travel_mode: "WALKING", apply_mode: "ORDER_AND_TIME",
    days: [{
      scheduled_date: "2027-06-11",
      available_windows: [{ starts_at: "2027-06-11T01:00:00.000Z", ends_at: "2027-06-11T17:00:00.000Z" }],
      requested: [{ activity_id: "day" }, { activity_id: "timed" }, { activity_id: "loose" }],
      movable_activity_ids: [],
      duration_overrides: [{ occurrence: { activity_id: "day" }, minutes: 45 }],
    }],
  });
  assert.deepEqual(visitRequest({ ...form, retime: true }, plan, trip).request.days[0].movable_activity_ids, ["timed"]);
  const order = visitRequest({ ...form, applyMode: "ORDER_ONLY", retime: true }, plan, trip).request.days[0];
  assert.deepEqual([order.requested.length, order.movable_activity_ids], [2, []]);
  for (const bad of [{ from: "21:00", to: "08:00" }, { day: "2027-06-10" }, { picked: ["day"] }, { minutes: { day: "0" } }]) assert.ok(visitRequest({ ...form, ...bad }, plan, trip).issue);
});

const preview = {
  id: "r", trip_id: "T", type: "ROUTE_ORDER", status: "PREVIEWED", base_plan_version: 4, expires_at: "2027-06-01T00:00:00Z", applicable: true, can_apply: true, scope: { apply_mode: "ORDER_AND_TIME" },
  apply_groups: [{ item_id: "g", before_order: ["day", "timed"], resulting_order: ["timed", "day"], operations: [{ type: "REORDER", activity_ids: ["timed", "day"] }] }],
  day_results: [{
    scheduled_date: "2027-06-11", ordered_occurrence_ids: ["loose", "timed", "day"], assumptions: [{ reason: "POLICY_ESTIMATE", occurrence_ids: [] }], warnings: [{ reason: "RESULTING_PLAN_OVERLAP", occurrence_ids: [] }], unchecked_constraints: [{ reason: "BRAND_NEW", occurrence_ids: [] }],
    outcomes: [
      { activity_id: "timed", status: "SCHEDULED_CHECKED", timing: { starts_at: "2027-06-11T02:00:00Z", ends_at: "2027-06-11T03:00:00Z", duration_minutes: 60 } },
      { activity_id: "day", status: "SCHEDULED_CONDITIONAL", timing: { starts_at: "2027-06-11T04:00:00Z", ends_at: "2027-06-11T04:45:00Z", duration_minutes: 45 } },
      { activity_id: "loose", status: "UNPLACED", reason: "NEEDS_DURATION" },
    ],
  }],
  provider_evidence: [{ is_mock: false, stale: true }],
};

test("rows show old and new times, and what did not fit comes last with a reason", () => {
  assert.deepEqual(visitRows(preview, plan, zone).map((x) => [x.id, x.time, x.oldTime, x.tone]), [["timed", "09:00–10:00", "22:00–23:00", "ok"], ["day", "11:00–11:45", undefined, "check"], ["loose", undefined, undefined, "out"]]);
  assert.equal(changesPlan(preview), true);
  const same = { ...preview, apply_groups: [{ ...preview.apply_groups[0], resulting_order: ["day", "timed"] }] };
  assert.equal(changesPlan(same), false);
  assert.equal(visitNotes(preview).length, 4);
  assert.ok(!reasonLabel("BRAND_NEW").includes("BRAND"));
  assert.match(visitError(new ApiError("UNSUPPORTED_DSS_SCOPE", "", 422)), /Đà Nẵng/);
});

test("an answer for another plan is refused, and applying carries version and key", async () => {
  const { request } = visitRequest(form, plan, trip);
  const calls = [];
  let answer = preview;
  const api = createTripsApi({ request: async (path, options) => { calls.push([path, options]); return answer; } });
  assert.equal(await api.previewVisitOrder("t", request), preview);
  assert.equal(calls[0][0], "/trips/t/recommendations/route-order");
  answer = { ...preview, base_plan_version: 3 };
  await assert.rejects(api.previewVisitOrder("t", request), { code: "INVALID_RESPONSE" });
  answer = { ...preview, status: "APPLIED" };
  await api.applyVisitOrder("r", { item_ids: ["g"], expected_plan_version: 4 }, "key");
  const [path, options] = calls.at(-1);
  assert.equal(path, "/recommendations/r/apply");
  assert.deepEqual([options.method, options.headers["Idempotency-Key"], options.body], ["POST", "key", { item_ids: ["g"], expected_plan_version: 4 }]);
});
