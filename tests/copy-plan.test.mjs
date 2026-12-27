import assert from "node:assert/strict";
import test from "node:test";
import { copiedTripId, copyOf, copyPlan, isTemplate, sampleSource, tripSource } from "../src/features/trips/model/copy-plan.ts";
import { sampleIds } from "../src/features/trips/model/sample-trips.ts";
import { ApiError } from "../src/shared/api/api-client.ts";
import { createTripsApi } from "../src/features/trips/api/trips.api.ts";

const ZONE = "Asia/Ho_Chi_Minh";
const target = { id: "new", start_at: "2028-02-27T17:00:00.000Z", timezone: ZONE };
const sourceTrip = { id: "11111111-1111-4111-8111-111111111111", start_at: "2027-06-09T17:00:00.000Z", end_at: "2027-06-12T17:00:00.000Z", timezone: ZONE };
const activity = (id, extra) => ({ id, title: id, description: null, activity_type: "OTHER", selected_location_id: null, starts_at: null, ends_at: null, scheduled_date: null, status: "COMPLETED", ...extra });
const sourcePlan = {
  selected_locations: [
    { id: "p1", name: "Chợ Hàn", address: "Đà Nẵng", latitude: "16.07", longitude: "108.22", provider_place_id: "poi:1", source: "PROVIDER" },
    { id: "p2", name: "Nhà bà", address: null, latitude: null, longitude: null, provider_place_id: null, source: "MANUAL" },
    { id: "p3", name: "Quán cũ", address: null, latitude: "16.1", longitude: "108.3", provider_place_id: "poi:gone", source: "PROVIDER" },
  ],
  activities: [
    activity("b", { position: 1, scheduled_date: "2027-06-11", selected_location_id: "p2", description: "mang quà" }),
    activity("a", { position: 0, starts_at: "2027-06-10T01:00:00.000Z", ends_at: "2027-06-10T18:30:00.000Z", selected_location_id: "p1" }),
    activity("c", { position: 2 }),
    activity("c", { position: 3 }),
  ],
  dress_codes: [{ id: "d1", scope_type: "ACTIVITY", plan_date: null, activity_id: "a", label: "Áo trắng", description: "be", reference_image_available: true }],
  packing_items: Array.from({ length: 60 }, (_, i) => ({ id: `k${i}`, name: `Món ${i % 30}`, quantity: "1.00", unit: null, note: "nhỏ", category: "Đồ", assigned_member_id: "m1", due_at: i ? null : "2027-06-09T13:00:00.000Z", status: "COMPLETED" })),
};

/** A server that enforces versions and the time-or-day rule. `lose` drops the nth write's answer. */
function server(lose) {
  const plan = {
    plan_version: 1, permissions: { can_edit: true }, capabilities: { locations_reorder: true, dress_codes_write: true, dress_code_images_write: true },
    selected_locations: [], activities: [], dress_codes: [], packing_items: [],
  };
  let ids = 0, writes = 0;
  const write = (version, change) => {
    assert.equal(version, plan.plan_version, "writes must follow each other");
    plan.plan_version++;
    const row = change();
    if (++writes === lose) throw new ApiError("NETWORK_ERROR", "lost");
    return { ...row, plan_version: plan.plan_version };
  };
  const add = (list, row) => { const saved = { id: `n${++ids}`, ...row }; list.push(saved); return saved; };
  const api = {
    plan: async () => structuredClone(plan),
    place: async (_trip, id) => { if (id === "poi:gone") throw new ApiError("NOT_FOUND", "", 404); return { selection_token: id }; },
    saveLocationToken: async (_t, input) => write(input.expected_plan_version, () => add(plan.selected_locations, { name: "Chợ Hàn", address: "x", latitude: "16.07", longitude: "108.22", provider_place_id: input.selection_token })),
    saveLocation: async (_t, { expected_plan_version, ...input }) => write(expected_plan_version, () => add(plan.selected_locations, { ...input, provider_place_id: null })),
    reorderLocations: async (_t, order, version) => {
      assert.deepEqual([...order].sort(), plan.selected_locations.map((x) => x.id).sort());
      return write(version, () => { plan.selected_locations = order.map((id) => plan.selected_locations.find((x) => x.id === id)); return {}; });
    },
    saveActivity: async (_t, _id, { expected_plan_version, ...input }) => {
      assert.ok(!(input.starts_at && input.scheduled_date), "a time or a day, never both");
      return write(expected_plan_version, () => add(plan.activities, { scheduled_date: null, ...input }));
    },
    copyPlanDressCode: async (_t, { expected_plan_version, ...input }) => write(expected_plan_version, () => add(plan.dress_codes, input)),
    savePackingBatch: async (_t, items, version) => { assert.ok(items.length <= 50); return write(version, () => { items.forEach((item) => add(plan.packing_items, item)); return {}; }); },
  };
  return { api, plan, writes: () => writes };
}
let keys = 0;
const newKey = () => `key-${++keys}`;
const strip = (plan) => {
  const names = new Map([...plan.selected_locations, ...plan.activities].map((x) => [x.id, x.name ?? x.title]));
  return JSON.parse(JSON.stringify({ ...plan, plan_version: 0 }, (key, value) => (key === "id" ? undefined : ["selected_location_id", "activity_id"].includes(key) ? names.get(value) ?? null : value)));
};

test("a duplicated trip keeps every item, moves each day and the clock stays the same", async () => {
  const { api, plan } = server();
  await copyPlan(api, target, tripSource(sourceTrip, sourcePlan), newKey, async (id) => `image-of-${id}`);
  assert.deepEqual(plan.selected_locations.map((x) => [x.name, x.provider_place_id]), [["Chợ Hàn", "poi:1"], ["Nhà bà", null], ["Quán cũ", null]]);
  assert.deepEqual(plan.activities.map((x) => [x.title, x.scheduled_date, x.starts_at, x.ends_at, x.position]), [
    ["a", null, "2028-02-28T01:00:00.000Z", "2028-02-28T18:30:00.000Z", 0],
    ["b", "2028-02-29", null, null, 1],
    ["c", null, null, null, 2],
    ["c", null, null, null, 3],
  ]);
  assert.equal(plan.activities[1].description, "mang quà");
  assert.equal(plan.dress_codes[0].activity_id, plan.activities[0].id);
  assert.equal(plan.dress_codes[0].reference_image_id, "image-of-d1");
  assert.equal(plan.packing_items.length, 60);
  assert.ok(plan.packing_items.every((x) => x.assigned_member_id === null && !("status" in x)));
  assert.equal(plan.packing_items[0].due_at, "2028-02-27T13:00:00.000Z");
});

test("plan copies use the legacy route only when explicitly supported", async () => {
  for (const supported of [true, false, undefined]) {
    const { api, plan } = server();
    plan.capabilities.dress_codes_write = supported;
    const requests = [];
    api.copyPlanDressCode = createTripsApi({
      request: async (path, options) => {
        requests.push({ path, ...options });
        return { plan_version: 2 };
      },
    }).copyPlanDressCode;
    const source = tripSource(sourceTrip, {
      ...sourcePlan, activities: [], selected_locations: [], packing_items: [],
      dress_codes: [{ ...sourcePlan.dress_codes[0], scope_type: "TRIP", activity_id: null }],
    });
    let uploads = 0;
    await copyPlan(api, target, source, () => "copy-key", async () => { uploads++; return "photo"; });
    assert.equal(uploads, supported ? 1 : 0);
    assert.equal(requests.length, supported ? 1 : 0);
    if (supported) {
      const [request] = requests;
      assert.equal(request.path, "/trips/new/dress-codes");
      assert.equal(request.method, "POST");
      assert.equal(request.headers["Idempotency-Key"], "copy-key");
      assert.deepEqual(request.body, {
        scope_type: "TRIP", plan_date: null, activity_id: null, label: "Áo trắng",
        description: "be", reference_image_id: "photo", expected_plan_version: 1,
      });
    }
  }
});

test("a lost answer at any write is resumed without duplicates", async () => {
  const source = tripSource(sourceTrip, sourcePlan);
  const whole = server();
  await copyPlan(whole.api, target, source, newKey);
  for (let lose = 1; lose <= whole.writes(); lose++) {
    const { api, plan } = server(lose);
    await assert.rejects(copyPlan(api, target, source, newKey));
    await copyPlan(api, target, source, newKey);
    assert.deepEqual(strip(plan), strip(whole.plan), `write ${lose}`);
  }
});

test("places someone else added stay, and the order is then left alone", async () => {
  const { api, plan } = server();
  plan.selected_locations.push({ id: "theirs", name: "Của bạn", latitude: "1", longitude: "1", provider_place_id: null });
  await copyPlan(api, target, tripSource(sourceTrip, sourcePlan), newKey);
  assert.equal(plan.selected_locations.length, 4);
  assert.equal(plan.selected_locations[0].id, "theirs");
});

test("every sample copies with one stop per activity on consecutive days", async () => {
  for (const id of sampleIds) {
    const { api, plan } = server();
    await copyPlan(api, target, sampleSource(id), newKey);
    assert.deepEqual(plan.activities.map((x) => x.selected_location_id), plan.selected_locations.map((x) => x.id));
    assert.equal(plan.activities[0].scheduled_date, "2028-02-28");
  }
});

test("only known samples and trip ids are templates", () => {
  assert.ok(isTemplate("blank") && isTemplate("dalat") && isTemplate(copyOf(sourceTrip.id)));
  assert.equal(copiedTripId(copyOf(sourceTrip.id)), sourceTrip.id);
  for (const bad of ["", "toString", "trip:1", null, 3]) assert.ok(!isTemplate(bad));
});
