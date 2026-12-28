import assert from "node:assert/strict";
import test from "node:test";
import { createApiClient } from "../src/shared/api/api-client.ts";
import { rebaseCommand } from "../src/features/finance/fund-sync.ts";
import { refundActionForm, refundActionLabel } from "../src/features/finance/forms.ts";
import { historyActionLabel } from "../src/features/finance/history-labels.ts";
import { refundActions, refundReturnNotice } from "../src/features/finance/model.ts";
import { createTripsApi } from "../src/features/trips/api/trips.api.ts";
import { departureBlockerLines } from "../src/features/trips/membership-operation.ts";

const fund = { id: "f1", holder_user_id: "binh", finance_version: 7, status: "OPEN" };
const names = { lan: "Lan", binh: "Bình", dung: "Dũng" };
const who = (id) => names[id];
const actor = (userId, owner = false) => ({ userId, owner, writable: true, holder: userId === "binh" });
const versions = { expected_finance_version: 7, expected_version: 3 };
const refund = (extra) => ({ id: "r1", version: 3, amount: "200000", member_user_id: "dung", payer_user_id: "lan", status: "HOLDER_REPORTED", ...extra });
const stuck = refund({ nonreceipt_confirmed_at: "now", previous_holder_confirmation_required: true });
const reversal = refund({ status: "CONFIRMED", reversal_requested_at: "now", reversal_reason: "Trả nhầm" });

test("the holder cancels a refund the former holder reported only after attesting the money came back", () => {
  assert.deepEqual(refundActions({ ...stuck, available_actions: ["CANCEL"] }, actor("binh")), ["cancel"]);
  assert.deepEqual(refundActions({ ...stuck, available_actions: [] }, actor("owner", true)), []);
  const form = refundActionForm(fund, stuck, "cancel", who, "binh");
  assert.equal(form.title, "Đã nhận lại tiền");
  assert.equal(form.description, "Lan báo đã hoàn 200.000 ₫ cho Dũng nhưng Dũng chưa nhận được. Chỉ xác nhận khi Lan đã đưa lại cho bạn đủ khoản này. Khoản hoàn sẽ được huỷ, tiền ở lại quỹ.");
  assert.equal(form.fields[0].options[0].label, "Tôi đã nhận đủ khoản tiền này từ Lan.");
  assert.throws(() => form.build({ reason: "Đã nhận lại" }), /Lan/);
  assert.throws(() => form.build({ verified: "yes" }), /Lý do/);
  const command = form.build({ verified: "yes", reason: "Đã nhận lại" });
  assert.equal(command.path, "/refunds/r1/cancel");
  assert.deepEqual(command.body, { reason: "Đã nhận lại", previous_holder_transfer_confirmed: true, ...versions });
});

test("every other refund cancellation never sends the attestation", () => {
  for (const row of [refund({ status: "PENDING" }), { ...stuck, previous_holder_confirmation_required: false }]) {
    const form = refundActionForm(fund, row, "cancel", who, "owner");
    assert.equal(form.title, "Hủy");
    assert.deepEqual(form.build({ verified: "yes", reason: "Nhầm" }).body, { reason: "Nhầm", ...versions });
  }
});

test("everybody but the holder reads who the refund is waiting for", () => {
  for (const userId of ["lan", "dung", "owner"])
    assert.equal(refundReturnNotice(stuck, "binh", userId, who), "Đang chờ Bình nhận lại 200.000 ₫ từ Lan.");
  assert.equal(refundReturnNotice(stuck, "binh", "binh", who), undefined);
  assert.equal(refundReturnNotice(refund(), "binh", "dung", who), undefined);
});

test("the recipient refuses a reversal and the holder withdraws it, with a reason", () => {
  assert.deepEqual(refundActions({ ...reversal, available_actions: ["CONSENT_REVERSAL", "CANCEL_REVERSAL"] }, actor("dung")), ["consent-reversal", "cancel-reversal"]);
  assert.equal(refundActionLabel(reversal, "cancel-reversal", false), "Không đồng ý đảo");
  for (const [userId, row, title] of [["dung", reversal, "Không đồng ý đảo"], ["binh", reversal, "Rút yêu cầu đảo"], ["binh", { ...reversal, member_user_id: "binh" }, "Rút yêu cầu đảo"]]) {
    const form = refundActionForm(fund, row, "cancel-reversal", who, userId);
    assert.equal(form.title, title);
    assert.equal(form.description, "Khoản hoàn giữ nguyên là đã nhận. Số dư quỹ không đổi.");
    assert.throws(() => form.build({}), /Lý do/);
    const command = form.build({ reason: "Tôi đã nhận đủ" });
    assert.equal(command.path, "/refunds/r1/cancel-reversal");
    assert.deepEqual(command.body, { reason: "Tôi đã nhận đủ", ...versions });
  }
  assert.equal(historyActionLabel("CANCEL_REFUND_REVERSAL"), "Huỷ yêu cầu đảo khoản hoàn");
});

test("an older server without available_actions is never offered the new actions", () => {
  for (const row of [reversal, { ...reversal, reversal_consented_at: "now" }])
    for (const userId of ["dung", "binh", "owner"]) assert.ok(!refundActions(row, actor(userId, userId === "owner")).includes("cancel-reversal"));
  assert.ok(!refundActions(refund({ nonreceipt_confirmed_at: "now" }), actor("binh")).includes("cancel"));
});

test("an attestation keeps the refund version it was read with, and a new holder must look again", () => {
  const command = refundActionForm(fund, stuck, "cancel", who, "binh").build({ verified: "yes", reason: "Đã nhận" });
  const now = { ...fund, finance_version: 9 };
  assert.deepEqual([rebaseCommand(command, fund, now).body.expected_version, rebaseCommand(command, fund, now).body.expected_finance_version], [3, 9]);
  assert.throws(() => rebaseCommand(command, fund, now, [{ ...stuck, version: 4 }]), /xem lại/);
  assert.throws(() => rebaseCommand(command, fund, { ...now, holder_user_id: "lan" }), /xem lại/);
});

test("leave and removal blockers read as sentences, including a kind this version does not know", async () => {
  const lines = departureBlockerLines({ can_leave: false, blockers: [{ kind: "UNSETTLED_HOLDER_MONEY", count: 2 }, { kind: "SOMETHING_NEW", count: 1 }, { kind: "toString", count: 1 }] });
  assert.deepEqual(lines, ["Còn khoản tiền người giữ quỹ cũ phải bàn giao hoặc đối chiếu xong. (2)", "Còn việc cần xử lý trước khi rời chuyến.", "Còn việc cần xử lý trước khi rời chuyến."]);
  assert.deepEqual(departureBlockerLines(undefined), []);
  const urls = [];
  const api = createTripsApi(createApiClient({ getBaseUrl: () => "https://gateway.test/api/v1", fetch: async (url) => {
    urls.push(url);
    return Response.json({ data: { can_leave: true, blockers: [] }, meta: {} });
  } }));
  await api.departurePreview("t1");
  await api.departurePreview("t1", "m1");
  assert.deepEqual(urls, ["https://gateway.test/api/v1/trips/t1/leave/preview", "https://gateway.test/api/v1/trips/t1/members/m1/removal-preview"]);
});
