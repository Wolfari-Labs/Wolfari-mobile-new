import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { ApiError } from "../src/shared/api/api-client.ts";
import { createOperationController } from "../src/shared/operations/controller.ts";
import { createAuthSession } from "../src/features/auth/session/auth-session.ts";
import { createCommandJournal } from "../src/features/finance/command.ts";
import { balanceLabel, contributionSummary } from "../src/features/finance/model.ts";
import { notificationDestination } from "../src/features/notifications/destination.ts";
import { dragMinutes, keepSlotTimes } from "../src/features/trips/model/schedule-draft.ts";
import { scheduleSave } from "../src/features/trips/model/schedule-save.ts";
import { regionBbox } from "../src/features/trips/model/place.ts";

const id = "12345678-1234-4123-8123-123456789012";
const watch = { kind: "watch", key: id, method: "POST", path: "/trips/demo/price-watches", body: { threshold_price: "500000" } };

function load(path, modules = {}, globals = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInNewContext(outputText, { exports, Blob, TextEncoder, Uint8Array, ...globals, require(name) {
    assert.ok(Object.hasOwn(modules, name), name);
    return modules[name];
  } });
  return exports;
}

test("native picker and copied covers serialize with the installed Expo multipart encoder", async () => {
  // Only the native file system and the underlying RN parts array are simulated.
  const { installFormDataPatch } = load("node_modules/expo/src/winter/FormData.ts");
  class Parts { _parts = []; }
  const FormData = installFormDataPatch(Parts);
  const { convertFormDataAsync } = load("node_modules/expo/src/winter/fetch/convertFormData.ts", {
    "../../utils/blobUtils": load("node_modules/expo/src/utils/blobUtils.ts"),
  });
  class File {
    name = "test.jpg";
    type = "image/jpeg";
    size = 5;
    constructor(uri) { this.exists = uri === "file:///test.jpg"; }
    async bytes() { return new TextEncoder().encode("photo"); }
  }
  const { pickedImageForm, withImageForm } = load("src/shared/files/upload-part.native.ts", {
    "expo-file-system": { File },
  }, { FormData });
  const verify = async (body) => {
    const data = new TextDecoder().decode((await convertFormDataAsync(body)).body);
    assert.match(data, /name="file"; filename=".*\.jpg"/);
    assert.match(data, /content-type: image\/jpeg/);
    assert.match(data, /photo/);
  };
  await verify(pickedImageForm({ uri: "file:///test.jpg" }));
  await withImageForm(new Blob(["photo"], { type: "image/jpeg" }), verify);
  assert.throws(() => pickedImageForm({ uri: "file:///missing.jpg" }), /chọn lại/);
  const legacy = new FormData();
  legacy.append("file", { uri: "file:///test.jpg", name: "test.jpg", type: "image/jpeg" });
  await assert.rejects(convertFormDataAsync(legacy), /Unsupported FormDataPart/);
});

test("only a definitive first watch capacity rejection releases the pending write", async () => {
  const data = new Map();
  const journal = () => createCommandJournal({
    get: async (key) => data.get(key), set: async (key, value) => data.set(key, value), remove: async key => data.delete(key),
  }, "watch");
  const rejected = (reason) => async () => { throw new ApiError("RESOURCE_EXHAUSTED", "test", 429, false, undefined, reason); };
  for (const reason of ["MEMBER_ACTIVE_WATCH_LIMIT", "TRIP_ACTIVE_WATCH_LIMIT"]) {
    const instance = journal();
    await assert.rejects(instance.send(watch, rejected(reason)));
    assert.equal(instance.pending, null);
    assert.equal(data.size, 0);
  }
  const first = journal();
  await assert.rejects(first.send(watch, rejected(undefined)));
  assert.equal(first.pending.key, id);
  await first.acknowledgeWatch();
  await assert.rejects(first.send(watch, async () => { throw new ApiError("NETWORK_ERROR", "lost", 0, true); }));
  const restored = journal();
  await restored.restore();
  await assert.rejects(restored.send(undefined, rejected("MEMBER_ACTIVE_WATCH_LIMIT")));
  assert.equal(restored.pending.key, id);
  await restored.send(undefined, async (old) => { assert.equal(old.key, id); return { id }; });
  assert.equal(data.size, 0);
});

test("form rejection stays editable while an uncertain write is retained for reconciliation", async () => {
  const command = { kind: "finance", method: "POST", title: "Expense", path: "/expenses", body: { amount: "123" } };
  for (const status of [409, 0]) {
    const controller = createOperationController({
      tripId: id, uuid: () => id, storageKey: "test",
      storage: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
      message: () => "refused", execute: async () => { throw new ApiError("TEST", "test", status); },
    });
    await controller.load();
    if (status === 409) {
      await assert.rejects(controller.submitForm(command), /refused/);
      assert.equal(controller.getSnapshot().pending, undefined);
    } else {
      assert.equal(await controller.submitForm(command), true);
      assert.equal(controller.getSnapshot().pending.key, id);
    }
  }
});

test("reported payments are separate from money due and high balances keep every digit", () => {
  const row = { member_user_id: id, amount: "120000", status: "PENDING" };
  assert.deepEqual(contributionSummary([row, { ...row, status: "TRANSFER_REPORTED" }, { ...row, status: "CONFIRMED" }, { ...row, member_user_id: "other" }], id),
    { due: 120000n, pending: 1, reported: 1 });
  assert.equal(balanceLabel("9007199254740993", 9007199254740992), "9.007.199.254.740.993 ₫");
});

test("joined member and invitation owner have different destinations", () => {
  assert.equal(notificationDestination({ type: "INVITATION_ACCEPTED", trip_id: id }).screen, "members");
  assert.equal(notificationDestination({ type: "MEMBER_JOINED", trip_id: id }).screen, "overview");
});

test("rounded Da Nang viewport stays within the Gateway's strict two-degree check", () => {
  for (let i = 0; i < 500; i++) {
    const box = regionBbox({ latitude: 16.0544 + i / 100000, longitude: 108.2022, latitudeDelta: 3, longitudeDelta: 4 });
    const [west, south, east, north] = box.split(",").map(Number);
    assert.ok(east > west && east - west <= 2 && north > south && north - south <= 2, box);
  }
});

test("dragging keeps short, long and edited durations", () => {
  const item = (id, start, length) => ({ id, starts_at: new Date(start * 60000).toISOString(), ends_at: new Date((start + length) * 60000).toISOString() });
  for (const length of [10, 15, 60, 600, 720]) {
    const a = item("a", 0, length), b = item("b", 180, 60);
    const slot = keepSlotTimes([a, b], ["b", "a"], "1970-01-01", row => dragMinutes(row, item("a", 0, 50), () => 90)).get("a");
    assert.equal((Date.parse(slot.ends_at) - Date.parse(slot.starts_at)) / 60000, length);
  }
});

test("interrupted schedule retries the exact step and does not repeat committed edits", async () => {
  const writes = [];
  let key = 0;
  const job = scheduleSave({
    activities: [{ id: "a" }, { id: "b" }], version: 4, clear: new Set(), timezone: "UTC", order: ["b", "a"],
    drafts: { a: { kind: "unscheduled" }, b: { kind: "day", date: "2027-06-01" } }, uuid: () => String(++key),
    async update(id, input, key) {
      writes.push([id, input.expected_plan_version, key]);
      if (writes.length === 2) throw new Error("lost");
      return { plan_version: input.expected_plan_version + 1 };
    },
    async reorder(ids, version, key) { writes.push([ids.join(), version, key]); return { plan_version: version + 1 }; },
  });
  await assert.rejects(job.resume(), /lost/);
  assert.equal(job.completed, 1);
  await job.resume();
  assert.deepEqual(writes, [["a", 4, "1"], ["b", 5, "2"], ["b", 5, "2"], ["b,a", 6, "3"]]);
});

test("a concurrent login cannot invalidate an outstanding session restore", async () => {
  const session = createAuthSession({
    storage: { get: async () => "saved", set: async () => {}, clear: async () => {} },
    login: async () => { throw new Error("bad password"); },
    refresh: async () => ({ access_token: "token", token_type: "Bearer", refresh_token: "new", expires_in: 900, profile: { id } }),
  });
  const restoring = session.restore();
  await assert.rejects(session.signIn({}), /khôi phục/);
  await restoring;
  assert.equal(session.getSnapshot().status, "authenticated");
});
