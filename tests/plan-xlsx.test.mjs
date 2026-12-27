import assert from "node:assert/strict";
import test from "node:test";
import { planSheets } from "../src/features/trips/model/plan-sheets.ts";
import { fileKind, MAX_SAVED, planFileName, savedFile, savedName, surplus } from "../src/shared/files/saved-files-model.ts";
import { workbook } from "../src/shared/files/xlsx.ts";

const plan = {
  selected_locations: [{ id: "p", name: "Chợ Hàn", address: "Đà Nẵng", latitude: "16.07", longitude: "108.22" }],
  activities: [
    { id: "late", title: "Chưa rõ", activity_type: "X1", selected_location_id: null, starts_at: null, ends_at: null, scheduled_date: null, position: 0, status: "TODO", description: null },
    { id: "a", title: "=Ăn sáng", activity_type: "FOOD", selected_location_id: "p", starts_at: "2027-06-10T01:00:00Z", ends_at: "2027-06-10T02:00:00Z", position: 1, status: "COMPLETED", description: "sớm" },
  ],
  packing_items: [{ name: "Ô", quantity: "2.00", unit: "cái", note: null, category: null, assigned_member_id: "m", due_at: null, status: "TODO" }],
  dress_codes: [{ scope_type: "ACTIVITY", activity_id: "a", plan_date: null, label: "Trắng", description: null }],
};

test("the plan becomes four sheets, unscheduled items last", () => {
  const sheets = planSheets({ timezone: "Asia/Ho_Chi_Minh" }, plan, () => "An");
  assert.deepEqual(sheets.map((x) => x.name), ["Lịch trình", "Địa điểm", "Hành lý", "Trang phục"]);
  assert.deepEqual(sheets[0].rows[0], ["T5, 10/06/2027", "08:00", "09:00", "=Ăn sáng", "Ăn uống", "Chợ Hàn", "Đà Nẵng", "sớm", "Đã xong"]);
  assert.equal(sheets[0].rows[1][0], "Chưa xếp ngày");
  assert.deepEqual(sheets[2].rows[0].slice(0, 5), ["Ô", 2, "cái", null, "An"]);
  assert.equal(sheets[3].rows[0][0], "=Ăn sáng");
  for (const sheet of sheets) for (const row of [sheet.widths, ...sheet.rows]) assert.equal(row.length, sheet.header.length);
  const text = new TextDecoder().decode(workbook(sheets));
  assert.ok(text.startsWith("PK") && text.includes(">=Ăn sáng</t>") && !text.includes("<f>"));
});

test("saved files are named, found again and pruned to the newest", () => {
  const name = planFileName("Đà Nẵng – Hội An!", "xlsx");
  assert.equal(name, "wolfari-da-nang-hoi-an.xlsx");
  assert.equal(planFileName("!!!", "pdf"), "wolfari-ke-hoach.pdf");
  assert.match(fileKind(name).type, /spreadsheetml/);
  const stored = savedName(name, 1_800_000_000_000);
  assert.deepEqual(savedFile("file:///x", stored, 9), { uri: "file:///x", name, createdAt: 1_800_000_000_000, size: 9 });
  assert.equal(savedFile("u", ".DS_Store", 1), undefined);
  const many = Array.from({ length: MAX_SAVED + 2 }, (_, i) => ({ uri: String(i), name, createdAt: i, size: 1 }));
  assert.deepEqual(surplus(many).map((x) => x.uri), ["1", "0"]);
});
